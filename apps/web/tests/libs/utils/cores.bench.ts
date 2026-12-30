import { readFileSync } from "node:fs"

import { Document, HeadingLevel, Packer, Paragraph } from "docx"
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate"
import { beforeAll, test } from "vitest"

import { scanBarcodePixels, generateBarcodeImage } from "@/libs/utils/barcode-wasm"
import { removeBackgroundWasm } from "@/libs/utils/background-removal-wasm"
import { extractMarkdownFromDocxWasm } from "@/libs/utils/document-wasm"
import { createGifDecoder, createGifEncoder, encodeGifImage } from "@/libs/utils/gif-wasm"
import { decodeImage } from "@/libs/utils/image-codec"
import { generateQrImage, scanQrPixels } from "@/libs/utils/qr-wasm"
import {
  convertCsvToJson,
  convertCsvToXlsx,
  convertJsonToCsv,
  convertJsonToXlsx,
  openXlsxWorkbook,
} from "@/libs/utils/tabular-wasm"
import { decodeTiffWasm, encodeTiffWasm } from "@/libs/utils/tiff-wasm"
import initBackgroundRemoval from "@/libs/wasm/background-removal-core/background_removal_core.js"
import {
  convert_pptx_to_pdf,
  initSync as initPptxPdfSync,
} from "@/libs/wasm/pptx-pdf-core/pptx_pdf_core.js"
import {
  convert_xlsx_to_pdf,
  initSync as initXlsxPdfSync,
} from "@/libs/wasm/xlsx-pdf-core/xlsx_pdf_core.js"
import { initBarcode } from "../../support/barcode"
import { initDocumentCore } from "../../support/document"
import { initImageCodecs } from "../../support/image-codecs"
import { initQr } from "../../support/qr"
import { initTabularCore } from "../../support/tabular"

const wasmUrl = (path: string) => new URL(`../../../src/libs/wasm/${path}`, import.meta.url)
const fixtureUrl = (name: string) => new URL(`../../support/fixtures/${name}`, import.meta.url)

const result = (name: string) => ({ writeResult: `.amp/in/bench-core-${name}.json` })
const fastRun = { time: 200, warmupTime: 0, warmupIterations: 1, iterations: 5 }
const slowRun = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

const makePhoto = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  let state = 0x12345678

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const noise = ((state >>> 24) % 25) - 12
      const offset = (y * width + x) * 4

      pixels[offset] = clamp(40 + (x / width) * 180 + noise)
      pixels[offset + 1] = clamp(50 + (y / height) * 120 + noise)
      pixels[offset + 2] = clamp(80 + Math.sin((x + y) / 80) * 100 + noise)
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const makeFrame = (width: number, height: number, frame: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      const wave = Math.sin((x + frame * 24) / 28) * 40
      const stripe = (x + frame * 16) % 64 < 32 ? 40 : 0

      pixels[offset] = clamp(70 + wave + stripe)
      pixels[offset + 1] = clamp(110 + (y / height) * 90 - wave)
      pixels[offset + 2] = clamp(150 + Math.cos((y - frame * 12) / 24) * 60)
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const makeStudioImage = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  let state = 0x9e3779b9

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const noise = ((state >>> 24) % 5) - 2
      const offset = (y * width + x) * 4
      const dx = x - width / 2
      const dy = y - height / 2
      const radius = Math.hypot(dx, dy)
      const inObject = radius < width * 0.24
      const inShadow = !inObject && radius < width * 0.29 && dy > 0

      if (inObject) {
        pixels[offset] = 52
        pixels[offset + 1] = 86
        pixels[offset + 2] = 132
      } else if (inShadow) {
        pixels[offset] = 182 + noise
        pixels[offset + 1] = 182 + noise
        pixels[offset + 2] = 182 + noise
      } else {
        pixels[offset] = 236 + noise
        pixels[offset + 1] = 236 + noise
        pixels[offset + 2] = 236 + noise
      }

      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const makeCsv = (rows: number, columns: number) => {
  const header = Array.from({ length: columns }, (_, column) => `column_${column + 1}`)
  const lines = [header.join(",")]

  for (let row = 1; row <= rows; row++) {
    lines.push(
      Array.from({ length: columns }, (_, column) =>
        column === 0 ? `row-${row}` : column === 1 ? String(row * 17) : `value ${row}-${column}`,
      ).join(","),
    )
  }

  return lines.join("\n")
}

const makeJson = (rows: number, columns: number) =>
  JSON.stringify(
    Array.from({ length: rows }, (_, index) => {
      const row = index + 1
      const record: Record<string, string | number> = {}

      for (let column = 1; column <= columns; column++) {
        record[`column_${column}`] =
          column === 1 ? `row-${row}` : column === 2 ? row * 17 : `value ${row}-${column}`
      }

      return record
    }),
  )

const makeWorkbookJson = (rows: number, columns: number) =>
  JSON.stringify([
    {
      name: "Sheet1",
      rows: [
        Array.from({ length: columns }, (_, column) => `column_${column + 1}`),
        ...Array.from({ length: rows }, (_, index) => {
          const row = index + 1

          return Array.from({ length: columns }, (_, column) =>
            column === 0 ? `row-${row}` : column === 1 ? row * 17 : `value ${row}-${column}`,
          )
        }),
      ],
    },
  ])

const makeSlidesPptx = (slideCount: number) => {
  const source = new Uint8Array(readFileSync(fixtureUrl("pptx-to-pdf.pptx")))
  const entries = unzipSync(source)
  const slideTemplates = [1, 2, 3].map((index) => ({
    slide: entries[`ppt/slides/slide${index}.xml`]!,
    rels: entries[`ppt/slides/_rels/slide${index}.xml.rels`]!,
  }))
  let presentation = strFromU8(entries["ppt/presentation.xml"]!)
  let rels = strFromU8(entries["ppt/_rels/presentation.xml.rels"]!)
  let contentTypes = strFromU8(entries["[Content_Types].xml"]!)
  const extraSlideIds: Array<string> = []
  const extraRels: Array<string> = []
  const extraTypes: Array<string> = []

  for (let index = 4; index <= slideCount; index++) {
    const template = slideTemplates[(index - 1) % slideTemplates.length]!
    const relationshipId = `rId${100 + index}`
    const slideId = 255 + index

    entries[`ppt/slides/slide${index}.xml`] = template.slide
    entries[`ppt/slides/_rels/slide${index}.xml.rels`] = template.rels
    extraSlideIds.push(`<p:sldId id="${slideId}" r:id="${relationshipId}"/>`)
    extraRels.push(
      `<Relationship Id="${relationshipId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index}.xml"/>`,
    )
    extraTypes.push(
      `<Override PartName="/ppt/slides/slide${index}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    )
  }

  presentation = presentation.replace("</p:sldIdLst>", `${extraSlideIds.join("")}</p:sldIdLst>`)
  rels = rels.replace("</Relationships>", `${extraRels.join("")}</Relationships>`)
  contentTypes = contentTypes.replace("</Types>", `${extraTypes.join("")}</Types>`)
  entries["ppt/presentation.xml"] = strToU8(presentation)
  entries["ppt/_rels/presentation.xml.rels"] = strToU8(rels)
  entries["[Content_Types].xml"] = strToU8(contentTypes)

  return zipSync(entries)
}

let photo1200: Uint8ClampedArray
let animatedFrames: ReadonlyArray<Uint8ClampedArray>
let animatedGif: Uint8Array
let qrPixels: ImageData
let qrText: string
let barcodePixels: ImageData
let barcodeText: string
let tiffBytes: Uint8Array
let csv: string
let json: string
let workbookJson: string
let csvWorkbook: Uint8Array
let docxBytes: Uint8Array
let pptxBytes: Uint8Array
let pptxFixtureBytes: Uint8Array
let xlsxFixtureBytes: Uint8Array
let studioPixels: Uint8ClampedArray

beforeAll(async () => {
  await initImageCodecs()
  initQr()
  initBarcode()
  initTabularCore()
  initDocumentCore()
  initPptxPdfSync({
    module: readFileSync(wasmUrl("pptx-pdf-core/pptx_pdf_core_bg.wasm")),
  })
  initXlsxPdfSync({
    module: readFileSync(wasmUrl("xlsx-pdf-core/xlsx_pdf_core_bg.wasm")),
  })
  await initBackgroundRemoval({
    module_or_path: readFileSync(
      wasmUrl("background-removal-core/background_removal_core_bg.wasm"),
    ),
  })

  photo1200 = makePhoto(1200, 800)
  studioPixels = makeStudioImage(512, 512)

  animatedFrames = Array.from({ length: 10 }, (_, index) => makeFrame(480, 270, index))
  const encoder = await createGifEncoder(480, 270, 64)

  for (const frame of animatedFrames) {
    encoder.writeFrame(frame, 80)
  }

  animatedGif = encoder.finish()
  encoder.free()
  tiffBytes = await encodeTiffWasm(photo1200, 1200, 800)

  qrText = `https://example.com/${"a".repeat(100)}`
  const qrImage = await decodeImage(await generateQrImage(qrText, false), "png")

  if (!qrImage) throw new Error("Could not decode the benchmark QR image.")

  qrPixels = qrImage

  const barcodeImage = await decodeImage(
    await generateBarcodeImage("code128", "Yohaku-2026", false),
    "png",
  )

  if (!barcodeImage) throw new Error("Could not decode the benchmark barcode image.")

  barcodePixels = barcodeImage
  barcodeText =
    (await scanBarcodePixels(barcodePixels.data, barcodePixels.width, barcodePixels.height))
      ?.text ?? ""

  if (barcodeText !== "Yohaku-2026") {
    throw new Error("The benchmark barcode did not scan back.")
  }

  csv = makeCsv(2000, 8)
  json = makeJson(2000, 8)
  workbookJson = makeWorkbookJson(2000, 8)
  csvWorkbook = await convertCsvToXlsx(csv, "Sheet1")

  const document = new Document({
    sections: [
      {
        children: Array.from({ length: 120 }, (_, index) => [
          new Paragraph({
            text: `Section ${index + 1} benchmark heading`,
            heading: HeadingLevel.HEADING_2,
          }),
          new Paragraph({
            text: `Paragraph ${index + 1} with **bold** and *italic* content for extraction.`,
          }),
        ]).flat(),
      },
    ],
  })

  docxBytes = new Uint8Array(await Packer.toBuffer(document))
  pptxFixtureBytes = new Uint8Array(readFileSync(fixtureUrl("pptx-to-pdf.pptx")))
  pptxBytes = makeSlidesPptx(30)
  xlsxFixtureBytes = new Uint8Array(readFileSync(fixtureUrl("excel-to-pdf.xlsx")))

  const removed = await removeBackgroundWasm(studioPixels, 512, 512)

  if (!removed) throw new Error("Background removal benchmark fixture did not run.")
}, 120_000)

test("encodes and decodes GIF", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("static 1200 × 800 RGBA → GIF", result("gif-static"), () =>
      encodeGifImage(photo1200, 1200, 800, 128),
    ),
    bench("animated 10 × 480 × 270 frames → GIF", result("gif-animated-encode"), async () => {
      const encoder = await createGifEncoder(480, 270, 64)

      for (const frame of animatedFrames) {
        encoder.writeFrame(frame, 80)
      }

      const bytes = encoder.finish()

      encoder.free()

      return bytes
    }),
    bench("decode animated GIF · 10 frames", result("gif-decode"), async () => {
      const decoder = await createGifDecoder(animatedGif)

      if (!decoder) throw new Error("Could not decode the benchmark GIF.")

      let frames = 0

      while (decoder.next()) {
        frames += 1
      }

      decoder.free()

      return frames
    }),
    slowRun,
  )
})

test("encodes and decodes TIFF", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("1200 × 800 RGBA → TIFF", result("tiff-encode"), () =>
      encodeTiffWasm(photo1200, 1200, 800),
    ),
    bench("1200 × 800 TIFF → RGBA", result("tiff-decode"), () => decodeTiffWasm(tiffBytes)),
  )
})

test("generates and scans QR codes and barcodes", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("QR SVG · 128-byte payload", result("qr-svg"), () => generateQrImage(qrText, true)),
    bench("QR PNG · 128-byte payload", result("qr-png"), () => generateQrImage(qrText, false)),
    bench("QR scan · generated PNG", result("qr-scan"), () =>
      scanQrPixels(qrPixels.data, qrPixels.width, qrPixels.height),
    ),
    bench("Code 128 SVG · Yohaku-2026", result("barcode-svg"), () =>
      generateBarcodeImage("code128", "Yohaku-2026", true),
    ),
    bench("Code 128 PNG · Yohaku-2026", result("barcode-png"), () =>
      generateBarcodeImage("code128", "Yohaku-2026", false),
    ),
    bench("Code 128 scan · generated PNG", result("barcode-scan"), () =>
      scanBarcodePixels(barcodePixels.data, barcodePixels.width, barcodePixels.height),
    ),
  )
})

test("converts tabular data", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("CSV → JSON · 2000 rows", result("tabular-csv-json"), () => convertCsvToJson(csv)),
    bench("JSON → CSV · 2000 rows", result("tabular-json-csv"), () => convertJsonToCsv(json)),
    bench("CSV → XLSX · 2000 rows", result("tabular-csv-xlsx"), () =>
      convertCsvToXlsx(csv, "Sheet1"),
    ),
    bench("JSON → XLSX · 2000 rows", result("tabular-json-xlsx"), () =>
      convertJsonToXlsx(workbookJson),
    ),
    bench("XLSX → CSV · 2000 rows", result("tabular-xlsx-csv"), async () => {
      const book = await openXlsxWorkbook(csvWorkbook)

      try {
        return book.sheetCsv(0)
      } finally {
        book.free()
      }
    }),
    slowRun,
  )
})

test("extracts Markdown from DOCX", { timeout: 120_000 }, async ({ bench }) => {
  await bench(`document-core · ${docxBytes.byteLength} byte DOCX`, result("docx-markdown"), () =>
    extractMarkdownFromDocxWasm(docxBytes),
  ).run(fastRun)
})

test("renders presentations and workbooks to PDF", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("pptx-pdf-core · 3 slides fixture", result("pptx-pdf-3"), () =>
      convert_pptx_to_pdf(pptxFixtureBytes),
    ),
    bench("pptx-pdf-core · 30 slides", result("pptx-pdf-30"), () => convert_pptx_to_pdf(pptxBytes)),
    bench("xlsx-pdf-core · 2-sheet fixture", result("xlsx-pdf-fixture"), () =>
      convert_xlsx_to_pdf(xlsxFixtureBytes, "a4", "landscape"),
    ),
    bench("xlsx-pdf-core · 2000-row workbook", result("xlsx-pdf-2000"), () =>
      convert_xlsx_to_pdf(csvWorkbook, "a4", "landscape"),
    ),
  )
})

test("removes a studio background", { timeout: 120_000 }, async ({ bench }) => {
  await bench(
    "background-removal-core · 512 × 512 studio image",
    result("background-removal"),
    () => removeBackgroundWasm(studioPixels, 512, 512),
  ).run(fastRun)
})
