import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { Document, Packer, Paragraph } from "docx"
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate"
import { decompressFrames, parseGIF } from "gifuct-js"
import { PDFDocument } from "pdf-lib"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..")
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(name)

  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback
}

const baselineRef = option("--ref", process.env.WASM_BASELINE_REF ?? "f5e28f0")
const baselineDir = option("--baseline-dir")
const iterations = Number(option("--iterations", process.env.FUZZ_ITERATIONS ?? "80"))
const seed = Number(option("--seed", process.env.FUZZ_SEED ?? "1599947316"))

if (!Number.isInteger(iterations) || iterations < 1) {
  throw new Error("--iterations must be a positive integer")
}

const failures = []
let checks = 0
const record = (condition, message, detail) => {
  checks += 1

  if (!condition) {
    failures.push(detail === undefined ? message : `${message}: ${detail}`)
  }
}
const describe = (error) =>
  error && typeof error === "object" && "message" in error ? String(error.message) : String(error)
const capture = (operation) => {
  try {
    return { ok: true, value: operation() }
  } catch (error) {
    return { ok: false, error: describe(error) }
  }
}
const captureAsync = async (operation) => {
  try {
    return { ok: true, value: await operation() }
  } catch (error) {
    return { ok: false, error: describe(error) }
  }
}
const trapPattern = /RuntimeError|unreachable|out of bounds|memory access|panic|abort/i
const noTrap = (result, label) => {
  if (!result.ok) {
    record(!trapPattern.test(result.error), `${label} trapped`, result.error)
  }
}

const rngFor = (value) => {
  let state = value >>> 0

  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rng = rngFor(seed)

const baselineFiles = [
  "xlsx-pdf-core/xlsx_pdf_core.js",
  "xlsx-pdf-core/xlsx_pdf_core_bg.wasm",
  "pptx-pdf-core/pptx_pdf_core.js",
  "pptx-pdf-core/pptx_pdf_core_bg.wasm",
  "gif-core/gif_core.js",
  "gif-core/gif_core_bg.wasm",
  "social-media-core/social_media_core.js",
  "social-media-core/social_media_core_bg.wasm",
  "word-pdf-core/word_pdf_core.js",
  "word-pdf-core/word_pdf_core_bg.wasm",
]
const prepareBaseline = () => {
  const root = mkdtempSync(join(tmpdir(), "yohaku-wasm-parity-"))

  for (const relative of baselineFiles) {
    const target = join(root, relative)
    const sources = [`apps/web/src/libs/wasm/${relative}`, `src/libs/wasm/${relative}`]
    let bytes
    let found = false

    for (const source of sources) {
      try {
        bytes = execFileSync("git", ["-C", repoRoot, "show", `${baselineRef}:${source}`], {
          maxBuffer: 128 * 1024 * 1024,
        })
        found = true
        break
      } catch {}
    }

    if (!found) {
      throw new Error(`Could not find ${relative} in ${baselineRef}.`)
    }

    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, bytes)
  }

  return root
}
const oldRoot = baselineDir ? resolve(baselineDir) : prepareBaseline()
const cleanup = () => {
  if (!baselineDir) {
    rmSync(oldRoot, { recursive: true, force: true })
  }
}

const loadOld = async (packageName, jsName, wasmName) => {
  const directory = join(oldRoot, packageName)
  const module = await import(pathToFileURL(join(directory, jsName)).href)
  const wasm = readFileSync(join(directory, wasmName))

  await module.default({ module_or_path: wasm })

  return module
}
const loadCurrent = async (packageName, jsName, wasmName) => {
  const directory = join(repoRoot, "apps/web/src/libs/wasm", packageName)
  const module = await import(pathToFileURL(join(directory, jsName)).href)
  const wasm = readFileSync(join(directory, wasmName))

  module.initSync({ module: wasm })

  return module
}

const pdfPages = async (bytes) => {
  const document = await PDFDocument.load(bytes)

  return {
    count: document.getPageCount(),
    sizes: document.getPages().map((page) => ({
      width: page.getWidth(),
      height: page.getHeight(),
    })),
  }
}
const pdfText = async (bytes) => {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const document = await task.promise
  const pages = []

  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim()

    pages.push(text)
  }

  await task.destroy()

  return pages
}
const closeEnough = (left, right, tolerance = 0.05) => Math.abs(left - right) <= tolerance
const samePageSizes = (left, right) =>
  left.sizes.length === right.sizes.length &&
  left.sizes.every(
    (size, index) =>
      closeEnough(size.width, right.sizes[index].width) &&
      closeEnough(size.height, right.sizes[index].height),
  )
const checkReadablePdf = async (result, label) => {
  if (!result.ok) {
    return null
  }

  const summary = await captureAsync(() => pdfPages(result.value))

  record(summary.ok, `${label} produced an unreadable PDF`, summary.error)

  return summary.ok ? summary.value : null
}

const mutateText = (text, random) => {
  if (text.length === 0) {
    return text
  }

  const operation = Math.floor(random() * 8)
  const at = Math.floor(random() * text.length)
  const length = 1 + Math.floor(random() * Math.max(1, Math.min(80, text.length - at)))

  if (operation === 0) return text.slice(0, at)
  if (operation === 1) return text.slice(0, at) + text.slice(at + length)
  if (operation === 2) return `${text.slice(0, at)}<${text.slice(at)}`
  if (operation === 3) return `${text.slice(0, at)}>${text.slice(at)}`
  if (operation === 4) return `${text.slice(0, at)}</x>${text.slice(at)}`
  if (operation === 5) return `${text.slice(0, at)}&<>"${text.slice(at)}`
  if (operation === 6) return text.replace("</", "</x")

  return text.replace(/>/, "")
}
const mutateBytes = (input, random) => {
  const output = input.slice()
  const operation = Math.floor(random() * 3)

  if (operation === 0) {
    return output.slice(0, Math.floor(random() * output.length))
  }

  if (operation === 1) {
    const count = 1 + Math.floor(random() * 12)

    for (let index = 0; index < count; index += 1) {
      const at = Math.floor(random() * output.length)

      output[at] = Math.floor(random() * 256)
    }

    return output
  }

  const at = Math.floor(random() * output.length)
  const length = 1 + Math.floor(random() * 48)

  output.fill(0, at, Math.min(output.length, at + length))

  return output
}
const xmlMutations = (text) => [
  ["truncate-half", text.slice(0, Math.floor(text.length / 2))],
  ["truncate-90", text.slice(0, Math.floor(text.length * 0.9))],
  ["drop-first-gt", text.replace(">", "")],
  ["extra-lt", text.replace("<", "<<")],
  ["append-broken", `${text}<broken>`],
  ["mismatch-prefix-close", text.replace("</", "</x")],
  ["remove-close", text.replace(/<\/[^>]+>/, "")],
]
const zipWithText = (archive, key, text) => zipSync({ ...archive, [key]: strToU8(text) })

const xlsxBytes = new Uint8Array(
  readFileSync(join(repoRoot, "apps/web/tests/support/fixtures/excel-to-pdf.xlsx")),
)
const pptxBytes = new Uint8Array(
  readFileSync(join(repoRoot, "apps/web/tests/support/fixtures/pptx-to-pdf.pptx")),
)
const makeDocx = async (paragraphs) => {
  const children = paragraphs.map((text) => new Paragraph(text))
  const document = new Document({ sections: [{ children }] })
  const bytes = await Packer.toBuffer(document)

  return new Uint8Array(bytes)
}
const basicDocx = await makeDocx(["Hello fuzz world", "Second paragraph"])
const longDocx = await makeDocx(
  Array.from(
    { length: 120 },
    (_, index) =>
      `Paragraph ${index + 1}: The quick brown fox jumps over the lazy dog. ` +
      "This is a representative line of body text used to compare pagination between renderers.",
  ),
)

let xlsxCurrent
let pptxCurrent
let gifCurrent
let socialCurrent
let wordCurrent
let xlsxOld
let pptxOld
let gifOld
let socialOld
let wordOld

try {
  ;[
    xlsxOld,
    xlsxCurrent,
    pptxOld,
    pptxCurrent,
    gifOld,
    gifCurrent,
    socialOld,
    socialCurrent,
    wordOld,
    wordCurrent,
  ] = await Promise.all([
    loadOld("xlsx-pdf-core", "xlsx_pdf_core.js", "xlsx_pdf_core_bg.wasm"),
    loadCurrent("xlsx-pdf-core", "xlsx_pdf_core.js", "xlsx_pdf_core_bg.wasm"),
    loadOld("pptx-pdf-core", "pptx_pdf_core.js", "pptx_pdf_core_bg.wasm"),
    loadCurrent("pptx-pdf-core", "pptx_pdf_core.js", "pptx_pdf_core_bg.wasm"),
    loadOld("gif-core", "gif_core.js", "gif_core_bg.wasm"),
    loadCurrent("gif-core", "gif_core.js", "gif_core_bg.wasm"),
    loadOld("social-media-core", "social_media_core.js", "social_media_core_bg.wasm"),
    loadCurrent("social-media-core", "social_media_core.js", "social_media_core_bg.wasm"),
    loadOld("word-pdf-core", "word_pdf_core.js", "word_pdf_core_bg.wasm"),
    loadCurrent("word-pdf-core", "word_pdf_core.js", "word_pdf_core_bg.wasm"),
  ])

  // XLSX: valid workbooks, malformed worksheet XML, malformed essential parts, and package corruption.
  {
    const oldResult = capture(() => xlsxOld.convert_xlsx_to_pdf(xlsxBytes, "a4", "landscape"))
    const newResult = capture(() => xlsxCurrent.convert_xlsx_to_pdf(xlsxBytes, "a4", "landscape"))

    record(oldResult.ok && newResult.ok, "XLSX valid fixture outcome differs")

    if (oldResult.ok && newResult.ok) {
      const oldPages = await pdfPages(oldResult.value)
      const newPages = await pdfPages(newResult.value)
      const oldText = await pdfText(oldResult.value)
      const newText = await pdfText(newResult.value)

      record(oldPages.count === newPages.count, "XLSX valid fixture page count differs")
      record(JSON.stringify(oldText) === JSON.stringify(newText), "XLSX valid fixture text differs")
    }

    const archive = unzipSync(xlsxBytes)
    const worksheetKeys = ["xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]

    for (const key of worksheetKeys) {
      const text = strFromU8(archive[key])

      for (const [name, mutated] of xmlMutations(text)) {
        const bytes = zipWithText(archive, key, mutated)
        const oldResult = capture(() => xlsxOld.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
        const newResult = capture(() => xlsxCurrent.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
        const label = `XLSX ${key} ${name}`

        record(oldResult.ok && newResult.ok, `${label} acceptance parity differs`)
        noTrap(oldResult, label)
        noTrap(newResult, label)
        await checkReadablePdf(oldResult, `${label} old`)
        await checkReadablePdf(newResult, `${label} new`)
      }
    }

    for (let index = 0; index < iterations; index += 1) {
      const key = worksheetKeys[index % worksheetKeys.length]
      const mutated = mutateText(strFromU8(archive[key]), rng)
      const bytes = zipWithText(archive, key, mutated)
      const oldResult = capture(() => xlsxOld.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
      const newResult = capture(() => xlsxCurrent.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
      const label = `XLSX fuzzed ${key} #${index}`

      record(oldResult.ok && newResult.ok, `${label} acceptance parity differs`)
      noTrap(oldResult, label)
      noTrap(newResult, label)
      await checkReadablePdf(oldResult, `${label} old`)
      await checkReadablePdf(newResult, `${label} new`)
    }

    for (const key of ["xl/workbook.xml", "xl/_rels/workbook.xml.rels"]) {
      const text = strFromU8(archive[key])

      for (const [name, mutated] of xmlMutations(text).slice(0, 3)) {
        const bytes = zipWithText(archive, key, mutated)
        const oldResult = capture(() => xlsxOld.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
        const newResult = capture(() => xlsxCurrent.convert_xlsx_to_pdf(bytes, "a4", "landscape"))

        record(!oldResult.ok && !newResult.ok, `XLSX malformed ${key} ${name} was accepted`)
      }
    }

    for (let index = 0; index < Math.max(8, Math.floor(iterations / 2)); index += 1) {
      const bytes = mutateBytes(xlsxBytes, rng)
      const oldResult = capture(() => xlsxOld.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
      const newResult = capture(() => xlsxCurrent.convert_xlsx_to_pdf(bytes, "a4", "landscape"))
      const label = `XLSX malformed package #${index}`

      noTrap(oldResult, label)
      noTrap(newResult, label)
      await checkReadablePdf(oldResult, `${label} old`)
      await checkReadablePdf(newResult, `${label} new`)
    }
  }

  // PPTX: valid slides, malformed XML parts, theme fallback, and package corruption.
  {
    const oldResult = capture(() => pptxOld.convert_pptx_to_pdf(pptxBytes))
    const newResult = capture(() => pptxCurrent.convert_pptx_to_pdf(pptxBytes))

    record(oldResult.ok && newResult.ok, "PPTX valid fixture outcome differs")

    if (oldResult.ok && newResult.ok) {
      const oldPages = await pdfPages(oldResult.value)
      const newPages = await pdfPages(newResult.value)
      const oldText = await pdfText(oldResult.value)
      const newText = await pdfText(newResult.value)

      record(oldPages.count === newPages.count, "PPTX valid fixture page count differs")
      record(samePageSizes(oldPages, newPages), "PPTX valid fixture page sizes differ")
      record(JSON.stringify(oldText) === JSON.stringify(newText), "PPTX valid fixture text differs")
    }

    const archive = unzipSync(pptxBytes)
    const essentialKeys = [
      "ppt/slides/slide1.xml",
      "ppt/slides/slide2.xml",
      "ppt/presentation.xml",
      "ppt/slideMasters/slideMaster1.xml",
      "ppt/slideLayouts/slideLayout1.xml",
    ]

    for (const key of essentialKeys) {
      const text = strFromU8(archive[key])

      for (const [name, mutated] of xmlMutations(text)) {
        const bytes = zipWithText(archive, key, mutated)
        const oldResult = capture(() => pptxOld.convert_pptx_to_pdf(bytes))
        const newResult = capture(() => pptxCurrent.convert_pptx_to_pdf(bytes))
        const label = `PPTX ${key} ${name}`

        record(!oldResult.ok && !newResult.ok, `${label} malformed XML was accepted`)
      }
    }

    const themeKey = "ppt/theme/theme1.xml"
    const themeText = strFromU8(archive[themeKey])

    for (let index = 0; index < iterations; index += 1) {
      const bytes = zipWithText(archive, themeKey, mutateText(themeText, rng))
      const oldResult = capture(() => pptxOld.convert_pptx_to_pdf(bytes))
      const newResult = capture(() => pptxCurrent.convert_pptx_to_pdf(bytes))
      const label = `PPTX fuzzed theme #${index}`

      record(oldResult.ok && newResult.ok, `${label} acceptance parity differs`)
      noTrap(oldResult, label)
      noTrap(newResult, label)
      const oldPages = await checkReadablePdf(oldResult, `${label} old`)
      const newPages = await checkReadablePdf(newResult, `${label} new`)

      if (oldPages && newPages) {
        record(oldPages.count === newPages.count, `${label} page count differs`)
      }
    }

    for (let index = 0; index < Math.max(8, Math.floor(iterations / 2)); index += 1) {
      const bytes = mutateBytes(pptxBytes, rng)
      const oldResult = capture(() => pptxOld.convert_pptx_to_pdf(bytes))
      const newResult = capture(() => pptxCurrent.convert_pptx_to_pdf(bytes))
      const label = `PPTX malformed package #${index}`

      noTrap(oldResult, label)
      noTrap(newResult, label)
      await checkReadablePdf(oldResult, `${label} old`)
      await checkReadablePdf(newResult, `${label} new`)
    }
  }

  // GIF: encoded frames must decode to identical rendered pixels and reject invalid lifecycle calls alike.
  {
    const encodeGif = (module, width, height, colors, frames) => {
      const encoder = capture(() => new module.WasmGifEncoder(width, height, colors))

      if (!encoder.ok) {
        return encoder
      }

      try {
        for (const [pixels, delay] of frames) {
          encoder.value.write_frame(pixels, delay)
        }

        return { ok: true, value: encoder.value.finish() }
      } catch (error) {
        return { ok: false, error: describe(error) }
      } finally {
        encoder.value.free?.()
      }
    }
    const decodeRendered = (bytes) => {
      const parsed = parseGIF(bytes)
      const { width, height } = parsed.lsd
      const frames = decompressFrames(parsed, true)
      const canvas = new Uint8ClampedArray(width * height * 4)
      const rendered = []

      for (const frame of frames) {
        for (let y = 0; y < frame.dims.height; y += 1) {
          for (let x = 0; x < frame.dims.width; x += 1) {
            const patch = (y * frame.dims.width + x) * 4
            const target = ((y + frame.dims.top) * width + (x + frame.dims.left)) * 4

            if (frame.patch[patch + 3] === 0) continue

            canvas[target] = frame.patch[patch]
            canvas[target + 1] = frame.patch[patch + 1]
            canvas[target + 2] = frame.patch[patch + 2]
            canvas[target + 3] = 255
          }
        }

        rendered.push({
          delay: frame.delay,
          width,
          height,
          pixels: Uint8ClampedArray.from(canvas),
        })
      }

      return rendered
    }
    const compareEncoded = (label, width, height, colors, frames) => {
      const oldResult = encodeGif(gifOld, width, height, colors, frames)
      const newResult = encodeGif(gifCurrent, width, height, colors, frames)

      record(oldResult.ok && newResult.ok, `${label} encoding outcome differs`)
      noTrap(oldResult, label)
      noTrap(newResult, label)

      if (!oldResult.ok || !newResult.ok) {
        return
      }

      const oldFrames = capture(() => decodeRendered(oldResult.value))
      const newFrames = capture(() => decodeRendered(newResult.value))

      record(oldFrames.ok && newFrames.ok, `${label} decode failed`)

      if (!oldFrames.ok || !newFrames.ok) {
        return
      }

      record(oldFrames.value.length === newFrames.value.length, `${label} frame count differs`)
      record(
        oldResult.value[0] === 0x47 &&
          oldResult.value
            .subarray(0, 6)
            .every((value, index) => value === "GIF89a".charCodeAt(index)) &&
          oldResult.value.at(-1) === 0x3b,
        `${label} old GIF header differs`,
      )
      record(
        newResult.value[0] === 0x47 &&
          newResult.value
            .subarray(0, 6)
            .every((value, index) => value === "GIF89a".charCodeAt(index)) &&
          newResult.value.at(-1) === 0x3b,
        `${label} new GIF header differs`,
      )

      const count = Math.min(oldFrames.value.length, newFrames.value.length)

      for (let index = 0; index < count; index += 1) {
        const oldFrame = oldFrames.value[index]
        const newFrame = newFrames.value[index]

        record(
          oldFrame.delay === newFrame.delay &&
            oldFrame.width === newFrame.width &&
            oldFrame.height === newFrame.height,
          `${label} frame ${index} metadata differs`,
        )
        record(
          oldFrame.pixels.length === newFrame.pixels.length &&
            oldFrame.pixels.every((value, at) => value === newFrame.pixels[at]),
          `${label} frame ${index} pixels differ`,
        )
      }
    }
    const makeFrame = (width, height, index, kind) => {
      const pixels = new Uint8Array(width * height * 4)

      for (let at = 0; at < width * height; at += 1) {
        const x = at % width
        const y = Math.floor(at / width)
        const offset = at * 4

        if (kind === "gradient") {
          pixels[offset] = ((x * 255) / Math.max(1, width - 1) + index * 3) & 255
          pixels[offset + 1] = ((y * 255) / Math.max(1, height - 1) + index) & 255
          pixels[offset + 2] = (((x + y) * 127) / Math.max(1, width + height) + index * 5) & 255
        } else if (kind === "solid") {
          pixels[offset] = (index * 73 + 40) & 255
          pixels[offset + 1] = (index * 131 + 10) & 255
          pixels[offset + 2] = (index * 197 + 200) & 255
        } else if (kind === "patch" && (x < 2 || y < 2 || x > width - 4 || y > height - 4)) {
          pixels[offset] = 240
          pixels[offset + 1] = 240
          pixels[offset + 2] = 240
        } else {
          pixels[offset] = Math.floor(rng() * 256)
          pixels[offset + 1] = Math.floor(rng() * 256)
          pixels[offset + 2] = Math.floor(rng() * 256)
        }

        pixels[offset + 3] = 255
      }

      return [pixels, 4 + index]
    }

    compareEncoded("GIF LZW reset noise", 96, 64, 128, [
      makeFrame(96, 64, 0, "noise"),
      makeFrame(96, 64, 1, "noise"),
    ])
    compareEncoded("GIF solid transitions", 64, 48, 128, [
      makeFrame(64, 48, 0, "solid"),
      makeFrame(64, 48, 1, "solid"),
      makeFrame(64, 48, 2, "solid"),
      makeFrame(64, 48, 3, "solid"),
      makeFrame(64, 48, 0, "solid"),
    ])

    const kinds = ["gradient", "patch", "noise", "solid"]

    for (let index = 0; index < Math.max(8, Math.floor(iterations / 4)); index += 1) {
      const width = 8 + Math.floor(rng() * 32)
      const height = 8 + Math.floor(rng() * 24)
      const colors = [8, 32, 128][index % 3]
      const frameCount = 1 + Math.floor(rng() * 3)
      const kind = kinds[index % kinds.length]
      const frames = []

      for (let frame = 0; frame < frameCount; frame += 1) {
        frames.push(makeFrame(width, height, frame, kind))
      }

      compareEncoded(`GIF fuzz #${index}`, width, height, colors, frames)
    }

    for (const [width, height] of [
      [0, 16],
      [721, 16],
      [16, 721],
    ]) {
      const oldResult = capture(() => new gifOld.WasmGifEncoder(width, height, 128))
      const newResult = capture(() => new gifCurrent.WasmGifEncoder(width, height, 128))

      record(
        !oldResult.ok && !newResult.ok && oldResult.error === newResult.error,
        `GIF invalid dimensions ${width}x${height} error differs`,
      )
    }

    const frame = new Uint8Array(16 * 16 * 4).fill(255)
    const runLifecycle = (module, mode) => {
      const encoder = capture(() => new module.WasmGifEncoder(16, 16, 128))

      if (!encoder.ok) {
        return encoder
      }

      try {
        if (mode === "frame-size") {
          encoder.value.write_frame(new Uint8Array(3), 10)
        } else {
          encoder.value.write_frame(frame, 10)
          encoder.value.finish()

          if (mode === "write-after-finish") {
            encoder.value.write_frame(frame, 10)
          } else if (mode === "finish-after-finish") {
            encoder.value.finish()
          }
        }

        return { ok: true }
      } catch (error) {
        return { ok: false, error: describe(error) }
      } finally {
        encoder.value.free?.()
      }
    }

    for (const mode of ["frame-size", "write-after-finish", "finish-after-finish"]) {
      const oldResult = runLifecycle(gifOld, mode)
      const newResult = runLifecycle(gifCurrent, mode)

      record(
        !oldResult.ok && !newResult.ok && oldResult.error === newResult.error,
        `GIF lifecycle ${mode} error differs`,
      )
    }
  }

  // Facebook: mock the browser fetch bridge and compare normalized metadata for valid and mutated pages.
  {
    const basePage =
      '<html><head><title>Fb</title><meta property="og:title" content="2.8M views &#xb7; 1.3K reactions | How to share | Facebook" /><meta property="og:description" content="Desc &amp; more" /></head><body><script>{"videoDeliveryLegacyFields":{"playable_duration_in_ms":74304,"browser_native_sd_url":"https:\\/\\/video.xx.fbcdn.net\\/sd.mp4?_nc_cat=1\\u00253D","browser_native_hd_url":"https:\\/\\/video.xx.fbcdn.net\\/hd.mp4?bitrate=2000000"}}</script></body></html>'
    const embedPage =
      '<script>{"hd_src":"https:\\/\\/video.xx.fbcdn.net\\/embed-hd.mp4?bitrate=900000","sd_src":"https:\\/\\/video.xx.fbcdn.net\\/embed-sd.mp4?bitrate=400000"}</script>'
    const makeResponse = (body, status = 200, headers = {}) => {
      const values = new Map(
        Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
      )
      const bytes = new TextEncoder().encode(body)

      return {
        status,
        ok: status >= 200 && status < 300,
        headers: { get: (name) => values.get(String(name).toLowerCase()) ?? null },
        async arrayBuffer() {
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        },
        async text() {
          return new TextDecoder().decode(bytes)
        },
      }
    }
    const makeFetch =
      ({
        page = basePage,
        embed = embedPage,
        pageStatus = 200,
        embedStatus = 200,
        finalUrl,
        calls,
      }) =>
      async (url) => {
        calls?.push(url)

        if (url.includes("/video/embed")) {
          return makeResponse(embed, embedStatus)
        }

        return makeResponse(page, pageStatus, finalUrl ? { "x-yohaku-final-url": finalUrl } : {})
      }
    const normalize = (value) => {
      if (Array.isArray(value)) {
        return value.map(normalize)
      }

      if (value && typeof value === "object") {
        const output = {}

        for (const key of Object.keys(value).sort()) {
          if (value[key] !== null && value[key] !== undefined) {
            output[key] = normalize(value[key])
          }
        }

        return output
      }

      return value
    }
    const resolveFacebook = async (module, url, fetchOptions) => {
      const calls = []
      const resolver = new module.MediaResolver(makeFetch({ ...fetchOptions, calls }))
      const result = await captureAsync(() => resolver.resolve(url))

      resolver.free?.()

      return result.ok
        ? { ok: true, value: normalize(result.value), calls }
        : { ok: false, error: result.error, calls }
    }
    const compareFacebook = async (label, url, fetchOptions, { compareError = true } = {}) => {
      const oldResult = await resolveFacebook(socialOld, url, fetchOptions)
      const newResult = await resolveFacebook(socialCurrent, url, fetchOptions)

      record(
        oldResult.ok === newResult.ok,
        `${label} outcome differs`,
        `${oldResult.ok ? "ok" : oldResult.error} vs ${newResult.ok ? "ok" : newResult.error}`,
      )

      if (oldResult.ok && newResult.ok) {
        const oldValue = JSON.stringify(oldResult.value)
        const newValue = JSON.stringify(newResult.value)

        record(
          oldValue === newValue,
          `${label} metadata differs`,
          `old=${oldValue.slice(0, 240)} new=${newValue.slice(0, 240)}`,
        )
      } else if (!oldResult.ok && !newResult.ok && compareError) {
        record(oldResult.error === newResult.error, `${label} error differs`)
      }

      record(
        JSON.stringify(oldResult.calls) === JSON.stringify(newResult.calls),
        `${label} fetch sequence differs`,
      )
    }
    const watchUrl = "https://www.facebook.com/watch/?v=10153231379946729"
    const videosUrl = "https://www.facebook.com/facebook/videos/10153231379946729/"

    await compareFacebook("Facebook page", videosUrl, {})
    await compareFacebook("Facebook watch", watchUrl, {})
    await compareFacebook("Facebook embed fallback", watchUrl, {
      page: "<html>no streams</html>",
    })
    await compareFacebook("Facebook login wall fallback", watchUrl, {
      page: "<html>You must log in to continue.</html>",
    })
    await compareFacebook("Facebook login wall error", watchUrl, {
      page: "<html>You must log in to continue.</html>",
      embedStatus: 404,
      embed: "missing",
    })
    await compareFacebook("Facebook HTTP error", watchUrl, { pageStatus: 404, page: "missing" })
    await compareFacebook("Facebook redirect final URL", watchUrl, { finalUrl: videosUrl })
    await compareFacebook("Facebook reel", "https://www.facebook.com/reel/10153231379946729", {})
    await compareFacebook("Facebook fb.watch metadata", "https://fb.watch/abc123/", {})
    await compareFacebook(
      "Facebook non-numeric watch id",
      "https://www.facebook.com/watch/?v=abc",
      {},
    )

    const rejectedUrl = "https://example.com/watch?v=123456"
    const oldRejected = await resolveFacebook(socialOld, rejectedUrl, {})
    const newRejected = await resolveFacebook(socialCurrent, rejectedUrl, {})

    record(!oldRejected.ok && !newRejected.ok, "Facebook unsupported URL outcome differs")

    for (let index = 0; index < iterations; index += 1) {
      await compareFacebook(`Facebook fuzzed page #${index}`, videosUrl, {
        page: mutateText(basePage, rng),
      })
    }
  }

  // Word: valid text and pagination, malformed essential XML, and corrupted package handling.
  {
    const compareValidDocx = async (label, bytes, expectedPages) => {
      const oldResult = capture(() => wordOld.convert_docx_to_pdf(bytes))
      const newResult = capture(() => wordCurrent.convert_docx_to_pdf(bytes))

      record(oldResult.ok && newResult.ok, `${label} outcome differs`)

      if (!oldResult.ok || !newResult.ok) {
        return
      }

      const oldPages = await pdfPages(oldResult.value)
      const newPages = await pdfPages(newResult.value)
      const oldText = await pdfText(oldResult.value)
      const newText = await pdfText(newResult.value)

      record(oldPages.count === newPages.count, `${label} page count differs`)
      record(oldPages.count === expectedPages, `${label} page count is not ${expectedPages}`)
      record(JSON.stringify(oldText) === JSON.stringify(newText), `${label} text differs`)
    }

    await compareValidDocx("Word valid document", basicDocx, 1)
    await compareValidDocx("Word 120-paragraph document", longDocx, 4)

    const wordNs =
      'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" ' +
      'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" ' +
      'xmlns:v="urn:schemas-microsoft-com:vml" ' +
      'xmlns:o="urn:schemas-microsoft-com:office:office"'
    const wordContentTypes =
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>' +
      '<Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/>' +
      '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      '<Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
      '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
      "</Types>"
    const wordRootRels =
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      "</Relationships>"
    const wordPackage = (body, extra = {}) =>
      zipSync({
        "[Content_Types].xml": strToU8(wordContentTypes),
        "_rels/.rels": strToU8(wordRootRels),
        "word/document.xml": strToU8(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${wordNs}><w:body>${body}</w:body></w:document>`,
        ),
        ...extra,
      })
    const wordSection = (inner = "") =>
      `<w:sectPr>${inner}<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>`
    const palette = new Uint8Array(
      readFileSync(join(repoRoot, "apps/web/tests/support/fixtures/palette.png")),
    )
    const wordImageRels = (extra = "") =>
      strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>' +
          extra +
          "</Relationships>",
      )
    const compareWordFeature = async (label, bytes, mode = "exact") => {
      const oldResult = capture(() => wordOld.convert_docx_to_pdf(bytes))
      const newResult = capture(() => wordCurrent.convert_docx_to_pdf(bytes))

      record(oldResult.ok && newResult.ok, `${label} outcome differs`)
      noTrap(oldResult, label)
      noTrap(newResult, label)

      if (!oldResult.ok || !newResult.ok) {
        return
      }

      const oldPages = await pdfPages(oldResult.value)
      const newPages = await pdfPages(newResult.value)
      const oldText = await pdfText(oldResult.value)
      const newText = await pdfText(newResult.value)

      record(oldPages.count === newPages.count, `${label} page count differs`)
      record(
        oldPages.sizes.every(
          (size, index) =>
            newPages.sizes[index] !== undefined &&
            closeEnough(size.width, newPages.sizes[index].width) &&
            closeEnough(size.height, newPages.sizes[index].height),
        ),
        `${label} page sizes differ`,
      )

      if (mode === "tokens") {
        const oldTokens = oldText
          .flatMap((page) => page.split(/\s+/))
          .sort((a, b) => a.localeCompare(b))
        const newTokens = newText
          .flatMap((page) => page.split(/\s+/))
          .sort((a, b) => a.localeCompare(b))

        record(
          JSON.stringify(oldTokens) === JSON.stringify(newTokens),
          `${label} text tokens differ`,
        )
      } else {
        record(JSON.stringify(oldText) === JSON.stringify(newText), `${label} text differs`)
      }
    }

    const justifyText =
      "This justified paragraph should wrap across multiple lines so the renderer stretches the spaces between words on every line except the final line while keeping the last line left aligned for normal Word behavior."
    const justifyDoc = wordPackage(
      `<w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:t>${justifyText}</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="2880"/><w:tab w:val="center" w:pos="5760"/><w:tab w:val="right" w:pos="8640"/></w:tabs></w:pPr>` +
        `<w:r><w:t>Left</w:t><w:tab/><w:t>Middle</w:t><w:tab/><w:t>Center</w:t><w:tab/><w:t>End</w:t></w:r></w:p>` +
        wordSection(),
    )

    await compareWordFeature("Word justified tabs", justifyDoc, "exact")

    const imageDrawing =
      '<w:drawing><wp:inline><wp:extent cx="1270000" cy="1270000"/><wp:docPr id="1" name="pic"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="1270000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>'
    const tableRow = (left, right) =>
      `<w:tr><w:tc><w:p><w:r><w:t>${left}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>${right}</w:t></w:r></w:p></w:tc></w:tr>`
    const tableDoc = wordPackage(
      `<w:tbl><w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>` +
        `<w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Merged cell</w:t></w:r></w:p><w:p><w:r>${imageDrawing}</w:r></w:p></w:tc>` +
        `<w:tc><w:p><w:r><w:t>Row A</w:t></w:r></w:p></w:tc></w:tr>` +
        `<w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc><w:tc><w:p><w:r><w:t>Row B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` +
        wordSection(),
      {
        "word/_rels/document.xml.rels": wordImageRels(),
        "word/media/image1.png": palette,
      },
    )

    await compareWordFeature("Word table merge images", tableDoc, "exact")

    const sectionHeader = `<?xml version="1.0"?><w:hdr ${wordNs}><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:hdr>`
    const sectionDoc = zipSync({
      "[Content_Types].xml": strToU8(wordContentTypes),
      "_rels/.rels": strToU8(wordRootRels),
      "word/document.xml": strToU8(
        `<?xml version="1.0"?><w:document ${wordNs}><w:body>` +
          `<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:pPr><w:r><w:t>Portrait</w:t></w:r></w:p>` +
          `<w:p><w:r><w:t>Landscape</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="15840" w:h="12240"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/header1.xml": strToU8(sectionHeader),
      "word/_rels/document.xml.rels": strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>',
      ),
    })

    await compareWordFeature("Word multiple sections", sectionDoc, "tokens")

    const columnsDoc = wordPackage(
      Array.from(
        { length: 18 },
        (_, index) =>
          `<w:p><w:r><w:t>Column paragraph ${index + 1}. Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore.</w:t></w:r></w:p>`,
      ).join("") +
        `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/><w:cols w:num="2" w:space="720"/></w:sectPr>`,
    )

    await compareWordFeature("Word columns", columnsDoc, "exact")

    const tableStyleXml =
      `<?xml version="1.0"?><w:styles ${wordNs}>` +
      `<w:style w:type="table" w:styleId="GridBlue"><w:tblPr><w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:color="FF0000"/><w:left w:val="single" w:sz="8" w:color="FF0000"/>` +
      `<w:bottom w:val="single" w:sz="8" w:color="FF0000"/><w:right w:val="single" w:sz="8" w:color="FF0000"/>` +
      `<w:insideH w:val="single" w:sz="8" w:color="FF0000"/><w:insideV w:val="single" w:sz="8" w:color="FF0000"/>` +
      `</w:tblBorders></w:tblPr>` +
      `<w:tblStylePr w:type="firstRow"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/></w:tcPr></w:tblStylePr>` +
      `<w:tblStylePr w:type="band1Horz"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/></w:tcPr></w:tblStylePr>` +
      `</w:style></w:styles>`
    const tableStyleDoc = wordPackage(
      `<w:tbl><w:tblPr><w:tblStyle w:val="GridBlue"/>` +
        `<w:tblLook w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="0"/></w:tblPr>` +
        `<w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>` +
        `${tableRow("Head A", "Head B")}${tableRow("Body A", "Body B")}${tableRow("Body C", "Body D")}</w:tbl>` +
        wordSection(),
      { "word/styles.xml": strToU8(tableStyleXml) },
    )

    await compareWordFeature("Word table styles", tableStyleDoc, "exact")

    const shapeDoc = wordPackage(
      `<w:tbl><w:tblPr><w:tblStyle w:val="GridBlue"/></w:tblPr><w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>${tableRow("X", "Y")}</w:tbl>` +
        `<w:p><w:r><w:t>Body</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p>` +
        `<w:p><w:r><w:t>After</w:t></w:r></w:p>` +
        wordSection(),
      {
        "word/styles.xml": strToU8(tableStyleXml),
        "word/footnotes.xml": strToU8(
          `<?xml version="1.0"?><w:footnotes ${wordNs}><w:footnote w:id="1"><w:p><w:r><w:t>Footnote body</w:t></w:r></w:p></w:footnote></w:footnotes>`,
        ),
      },
    )

    const oldShape = capture(() => wordOld.convert_docx_to_pdf(shapeDoc))
    const newShape = capture(() => wordCurrent.convert_docx_to_pdf(shapeDoc))

    record(oldShape.ok && newShape.ok, "Word footnote feature outcome differs")

    if (oldShape.ok && newShape.ok) {
      const oldPages = await pdfText(oldShape.value)
      const newPages = await pdfText(newShape.value)

      for (const needle of ["X", "Y", "Body", "After", "Footnote body"]) {
        record(
          oldPages.join(" ").includes(needle) && newPages.join(" ").includes(needle),
          `Word footnote feature missing ${needle}`,
        )
      }
    }

    const drawingTextBox =
      '<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="2" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>1524000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>127000</wp:posOffset></wp:positionV><wp:extent cx="3048000" cy="1143000"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="2" name="TextBox"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:spPr/><wps:txbx><w:txbxContent><w:p><w:r><w:t>Box text</w:t></w:r></w:p></w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing>'
    const vmlTextBox =
      '<w:pict><v:shape style="position:absolute;margin-left:340pt;margin-top:200pt;width:120pt;height:50pt"><v:textbox><w:txbxContent><w:p><w:r><w:t>VML box</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict>'
    const shapesDoc = wordPackage(
      `<w:p><w:r><w:t>Body shapes</w:t></w:r><w:r>${drawingTextBox}</w:r><w:r>${vmlTextBox}</w:r></w:p>` +
        `<w:p><w:r>${imageDrawing}</w:r></w:p>` +
        wordSection(),
      {
        "word/_rels/document.xml.rels": wordImageRels(),
        "word/media/image1.png": palette,
      },
    )

    await compareWordFeature("Word text boxes and VML shapes", shapesDoc, "tokens")

    const nestedTableDoc = zipSync({
      "[Content_Types].xml": strToU8(wordContentTypes),
      "_rels/.rels": strToU8(wordRootRels),
      "word/document.xml": strToU8(
        `<?xml version="1.0"?><w:document ${wordNs}><w:body>` +
          `<w:tbl><w:tblGrid><w:gridCol w:w="5760"/><w:gridCol w:w="2880"/></w:tblGrid>` +
          `<w:tr><w:tc><w:p><w:r><w:t>Outer cell</w:t></w:r></w:p>` +
          `<w:tbl><w:tblGrid><w:gridCol w:w="2880"/><w:gridCol w:w="2880"/></w:tblGrid>${tableRow("Inner A", "Inner B")}</w:tbl></w:tc>` +
          `<w:tc><w:p><w:r><w:t>Right cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` +
          `<w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/header1.xml": strToU8(
        `<?xml version="1.0"?><w:hdr ${wordNs}><w:tbl><w:tblGrid><w:gridCol w:w="5760"/><w:gridCol w:w="3240"/></w:tblGrid>${tableRow("Header left", "Header right")}</w:tbl></w:hdr>`,
      ),
      "word/footer1.xml": strToU8(
        `<?xml version="1.0"?><w:ftr ${wordNs}><w:tbl><w:tblGrid><w:gridCol w:w="5760"/><w:gridCol w:w="3240"/></w:tblGrid>${tableRow("Footer left", "Footer right")}</w:tbl></w:ftr>`,
      ),
      "word/_rels/document.xml.rels": strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
          '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
          "</Relationships>",
      ),
    })

    const oldNested = capture(() => wordOld.convert_docx_to_pdf(nestedTableDoc))
    const newNested = capture(() => wordCurrent.convert_docx_to_pdf(nestedTableDoc))

    record(oldNested.ok && newNested.ok, "Word nested/header table outcome differs")

    if (oldNested.ok && newNested.ok) {
      const oldText = (await pdfText(oldNested.value)).join(" ")
      const newText = (await pdfText(newNested.value)).join(" ")

      for (const needle of [
        "Outer cell",
        "Inner A",
        "Inner B",
        "Right cell",
        "Header left",
        "Header right",
        "Footer left",
        "Footer right",
      ]) {
        record(
          oldText.includes(needle) && newText.includes(needle),
          `Word nested/header table missing ${needle}`,
        )
      }
    }

    const numberingXml =
      `<?xml version="1.0"?><w:numbering ${wordNs}>` +
      `<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>` +
      `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
      `<w:num w:numId="2"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num></w:numbering>`
    const numberingDoc = wordPackage(
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Item one</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Item two</w:t></w:r></w:p>` +
        `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr><w:r><w:t>Item five</w:t></w:r></w:p>` +
        wordSection(),
      { "word/numbering.xml": strToU8(numberingXml) },
    )

    await compareWordFeature("Word numbering overrides", numberingDoc, "tokens")

    const featureCount = Math.max(6, Math.floor(iterations / 8))

    for (let index = 0; index < featureCount; index += 1) {
      const words = Array.from(
        { length: 18 + Math.floor(rng() * 18) },
        () => ["alpha", "beta", "gamma", "delta", "epsilon", "zeta"][Math.floor(rng() * 6)],
      ).join(" ")
      const align = ["both", "left", "center", "right"][index % 4]
      const tabAlign = ["left", "center", "right", "decimal"][index % 4]
      const tabPosition = 1440 + Math.floor(rng() * 8) * 720
      const docBytes = wordPackage(
        `<w:p><w:pPr><w:jc w:val="${align}"/></w:pPr><w:r><w:t>${words}</w:t></w:r></w:p>` +
          `<w:p><w:pPr><w:tabs><w:tab w:val="${tabAlign}" w:pos="${tabPosition}"/></w:tabs></w:pPr>` +
          `<w:r><w:t>First</w:t><w:tab/><w:t>Second</w:t></w:r></w:p>` +
          wordSection(),
      )

      await compareWordFeature(`Word fuzzed justify/tabs #${index}`, docBytes, "exact")

      const cols = 1 + Math.floor(rng() * 3)
      const space = 360 + Math.floor(rng() * 6) * 180
      const paragraphs = 4 + Math.floor(rng() * 10)
      const colBody = Array.from(
        { length: paragraphs },
        (_, pIndex) =>
          `<w:p><w:r><w:t>Paragraph ${pIndex + 1} ${Array.from({ length: 10 + Math.floor(rng() * 12) }, (_, wIndex) => `t${(pIndex * 17 + wIndex * 13) % 97}`).join(" ")}</w:t></w:r></w:p>`,
      ).join("")
      const colBytes = wordPackage(
        `${colBody}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/><w:cols w:num="${cols}" w:space="${space}"/></w:sectPr>`,
      )

      await compareWordFeature(`Word fuzzed columns #${index}`, colBytes, "tokens")

      const rows = 2 + Math.floor(rng() * 3)
      const tableRows = Array.from({ length: rows }, (_, rowIndex) =>
        tableRow(`R${rowIndex}A`, `R${rowIndex}B`),
      ).join("")
      const styledTable = wordPackage(
        `<w:tbl><w:tblPr><w:tblStyle w:val="GridBlue"/>` +
          `<w:tblLook w:firstRow="${index % 2}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="${index % 3 === 0 ? 1 : 0}" w:noVBand="1"/></w:tblPr>` +
          `<w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>${tableRows}</w:tbl>` +
          wordSection(),
        { "word/styles.xml": strToU8(tableStyleXml) },
      )

      await compareWordFeature(`Word fuzzed table style #${index}`, styledTable, "exact")

      if (index < Math.max(3, Math.floor(featureCount / 2))) {
        const landscape = index % 2 === 0
        const width = landscape ? 15840 : 12240
        const height = landscape ? 12240 : 15840
        const sectionFuzz = zipSync({
          "[Content_Types].xml": strToU8(wordContentTypes),
          "_rels/.rels": strToU8(wordRootRels),
          "word/document.xml": strToU8(
            `<?xml version="1.0"?><w:document ${wordNs}><w:body>` +
              `<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rIdH"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:pPr><w:r><w:t>First section ${index}</w:t></w:r></w:p>` +
              `<w:p><w:r><w:t>Second section ${index}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="${width}" w:h="${height}"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>` +
              `</w:body></w:document>`,
          ),
          "word/header1.xml": strToU8(sectionHeader),
          "word/_rels/document.xml.rels": strToU8(
            '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/></Relationships>',
          ),
        })

        await compareWordFeature(`Word fuzzed sections #${index}`, sectionFuzz, "tokens")
      }

      const malformedFeature = zipWithText(
        unzipSync(shapeDoc),
        "word/document.xml",
        mutateText(strFromU8(unzipSync(shapeDoc)["word/document.xml"]), rng),
      )
      const oldMalformed = capture(() => wordOld.convert_docx_to_pdf(malformedFeature))
      const newMalformed = capture(() => wordCurrent.convert_docx_to_pdf(malformedFeature))
      const malformedLabel = `Word malformed feature #${index}`

      noTrap(oldMalformed, malformedLabel)
      noTrap(newMalformed, malformedLabel)
      await checkReadablePdf(oldMalformed, `${malformedLabel} old`)
      await checkReadablePdf(newMalformed, `${malformedLabel} new`)
    }

    const archive = unzipSync(basicDocx)
    const essentialKeys = ["word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels"]

    for (const key of essentialKeys) {
      const text = strFromU8(archive[key])

      for (const [name, mutated] of xmlMutations(text)) {
        const bytes = zipWithText(archive, key, mutated)
        const oldResult = capture(() => wordOld.convert_docx_to_pdf(bytes))
        const newResult = capture(() => wordCurrent.convert_docx_to_pdf(bytes))
        const label = `Word ${key} ${name}`

        record(!oldResult.ok && !newResult.ok, `${label} malformed XML was accepted`)
      }
    }

    const missingDocument = { ...archive }

    delete missingDocument["word/document.xml"]
    const missingResult = capture(() => wordCurrent.convert_docx_to_pdf(zipSync(missingDocument)))

    record(!missingResult.ok, "Word missing document.xml was accepted")
    record(
      !capture(() => wordOld.convert_docx_to_pdf(zipSync(missingDocument))).ok,
      "Word old missing document.xml was accepted",
    )

    for (let index = 0; index < iterations; index += 1) {
      const bytes = zipWithText(
        archive,
        "word/document.xml",
        mutateText(strFromU8(archive["word/document.xml"]), rng),
      )
      const oldResult = capture(() => wordOld.convert_docx_to_pdf(bytes))
      const newResult = capture(() => wordCurrent.convert_docx_to_pdf(bytes))
      const label = `Word fuzzed document.xml #${index}`

      noTrap(oldResult, label)
      noTrap(newResult, label)
      record(
        !newResult.ok || (await captureAsync(() => pdfPages(newResult.value))).ok,
        `${label} produced an unreadable PDF`,
      )
    }

    for (let index = 0; index < Math.max(8, Math.floor(iterations / 2)); index += 1) {
      const bytes = mutateBytes(basicDocx, rng)
      const oldResult = capture(() => wordOld.convert_docx_to_pdf(bytes))
      const newResult = capture(() => wordCurrent.convert_docx_to_pdf(bytes))
      const label = `Word malformed package #${index}`

      noTrap(oldResult, label)
      noTrap(newResult, label)
      await checkReadablePdf(oldResult, `${label} old`)
      await checkReadablePdf(newResult, `${label} new`)
    }
  }
} finally {
  cleanup()
}

if (failures.length > 0) {
  process.stderr.write(
    `WASM parity fuzz failed (${failures.length}/${checks} checks, ref ${baselineRef}, seed ${seed}, iterations ${iterations}):\n`,
  )

  for (const failure of failures.slice(0, 40)) {
    process.stderr.write(`- ${failure}\n`)
  }

  if (failures.length > 40) {
    process.stderr.write(`- ... and ${failures.length - 40} more\n`)
  }

  process.exitCode = 1
} else {
  process.stdout.write(
    `WASM parity fuzz passed: ${checks} checks against ref ${baselineRef} (seed ${seed}, iterations ${iterations})\n`,
  )
}
