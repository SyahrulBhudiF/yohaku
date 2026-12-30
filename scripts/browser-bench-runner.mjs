const output = (() => {
  const existing = document.getElementById("output")

  if (existing) return existing

  const element = document.createElement("pre")

  element.id = "output"
  document.body.append(element)

  return element
})()

const measure = async (group, name, fn, iterations = 5, warmup = 1) => {
  for (let index = 0; index < warmup; index++) {
    await fn()
  }

  const times = []

  for (let index = 0; index < iterations; index++) {
    const start = performance.now()

    await fn()
    times.push(performance.now() - start)
  }

  times.sort((left, right) => left - right)
  const medianMs = times[Math.floor(times.length / 2)]
  const result = { group, name, medianMs: Math.round(medianMs * 100) / 100, iterations }

  output.textContent += `\n${name}: ${result.medianMs} ms`

  return result
}

const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)))

const makePhoto = (width, height) => {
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

const makeTransparentGraphic = (width, height) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  const centerX = (width - 1) / 2
  const centerY = (height - 1) / 2

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - centerX
      const dy = y - centerY
      const radius = Math.sqrt(dx * dx + dy * dy)
      const offset = (y * width + x) * 4

      if (radius < width * 0.42) {
        pixels[offset] = clamp(30 + (x / width) * 120)
        pixels[offset + 1] = clamp(110 + (y / height) * 80)
        pixels[offset + 2] = 220
        pixels[offset + 3] = radius < width * 0.2 ? 255 : 140
      }
    }
  }

  return pixels
}

const makeFlatCard = (width, height) => {
  const pixels = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      const margin = width * 0.08
      const inCard = x > margin && x < width - margin && y > margin && y < height - margin
      const inBar = inCard && y > height * 0.25 && y < height * 0.31 && x < width * 0.72

      pixels[offset] = inBar ? 34 : inCard ? 238 : 247
      pixels[offset + 1] = inBar ? 42 : inCard ? 235 : 244
      pixels[offset + 2] = inBar ? 58 : inCard ? 228 : 239
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const makeSourceImage = async () => {
  const width = 1200
  const height = 800
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d")

  if (!context) throw new Error("OffscreenCanvas 2D context is unavailable.")

  const pixels = makePhoto(width, height)
  const image = new ImageData(pixels, width, height)

  context.putImageData(image, 0, 0)

  const [pngBlob, jpegBlob] = await Promise.all([
    canvas.convertToBlob({ type: "image/png" }),
    canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 }),
  ])

  return {
    png: new Uint8Array(await pngBlob.arrayBuffer()),
    jpeg: new Uint8Array(await jpegBlob.arrayBuffer()),
    pixels,
  }
}

const fetchBytes = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer())

const bytesToFile = (bytes, name, type) => new File([bytes], name, { type })

const crcTable = (() => {
  const table = new Uint32Array(256)

  for (let index = 0; index < 256; index++) {
    let value = index

    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }

    table[index] = value >>> 0
  }

  return table
})()

const crc32 = (bytes) => {
  let value = 0xffffffff

  for (const byte of bytes) {
    value = crcTable[(value ^ byte) & 0xff] ^ (value >>> 8)
  }

  return (value ^ 0xffffffff) >>> 0
}

const pngWithTextChunk = (png) => {
  const type = new TextEncoder().encode("tEXt")
  const data = new TextEncoder().encode("Comment\0Benchmark metadata")
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)

  view.setUint32(0, data.length)
  chunk.set(type, 4)
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))

  const output = new Uint8Array(png.byteLength + chunk.byteLength)

  output.set(png.subarray(0, png.byteLength - 12), 0)
  output.set(chunk, png.byteLength - 12)
  output.set(png.subarray(png.byteLength - 12), png.byteLength - 12 + chunk.byteLength)

  return output
}

const jpegWithComment = (jpeg) => {
  const comment = new TextEncoder().encode("Benchmark metadata")
  const segment = new Uint8Array(4 + comment.length)
  const view = new DataView(segment.buffer)

  segment[0] = 0xff
  segment[1] = 0xfe
  view.setUint16(2, comment.length + 2)
  segment.set(comment, 4)

  const output = new Uint8Array(jpeg.byteLength + segment.byteLength)

  output.set(jpeg.subarray(0, 2), 0)
  output.set(segment, 2)
  output.set(jpeg.subarray(2), 2 + segment.byteLength)

  return output
}

const makeMarkdown = (sections) =>
  Array.from({ length: sections }, (_, index) => {
    const section = index + 1

    return [
      `## Section ${section}`,
      "",
      `Paragraph ${section} with **bold** text, *italic* notes, and a [link](https://example.com/${section}).`,
      "",
      "- first item",
      "- second item",
      "",
      "| Name | Value |",
      "| --- | --- |",
      `| row ${section} | ${section * 17} |`,
      "",
      "```txt",
      `const value = ${section}`,
      "```",
    ].join("\n")
  }).join("\n\n")

const makeCsv = (rows, columns) => {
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

const makeJson = (rows, columns) =>
  JSON.stringify(
    Array.from({ length: rows }, (_, index) => {
      const row = index + 1
      const record = {}

      for (let column = 1; column <= columns; column++) {
        record[`column_${column}`] =
          column === 1 ? `row-${row}` : column === 2 ? row * 17 : `value ${row}-${column}`
      }

      return record
    }),
  )

const makeSlidesPptx = async (source, slideCount) => {
  const { strFromU8, strToU8, unzipSync, zipSync } = await import("fflate")
  const entries = unzipSync(source)
  const slideTemplates = [1, 2, 3].map((index) => ({
    slide: entries[`ppt/slides/slide${index}.xml`],
    rels: entries[`ppt/slides/_rels/slide${index}.xml.rels`],
  }))
  let presentation = strFromU8(entries["ppt/presentation.xml"])
  let rels = strFromU8(entries["ppt/_rels/presentation.xml.rels"])
  let contentTypes = strFromU8(entries["[Content_Types].xml"])
  const extraSlideIds = []
  const extraRels = []
  const extraTypes = []

  for (let index = 4; index <= slideCount; index++) {
    const template = slideTemplates[(index - 1) % slideTemplates.length]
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

const makeTextPdf = async (pageCount, label, rows = 0) => {
  const { PDFDocument, StandardFonts } = await import("pdf-lib")
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    const page = document.addPage()

    page.drawText(`${label} page ${pageNumber}`, { font, x: 48, y: 750, size: 12 })

    for (let row = 1; row <= rows; row++) {
      page.drawText(`Item ${row} · value ${row * 17} · report content`, {
        font,
        x: 48,
        y: 720 - row * 26,
        size: 10,
      })
    }
  }

  return new Uint8Array(await document.save())
}

const makeFormPdf = async (fieldCount) => {
  const { PDFDocument, StandardFonts } = await import("pdf-lib")
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const form = document.getForm()
  const perPage = 10
  const pages = []

  for (let index = 0; index < Math.ceil(fieldCount / perPage); index++) {
    pages.push(document.addPage([400, 600]))
  }

  for (let index = 0; index < fieldCount; index++) {
    const field = form.createTextField(`field.${index + 1}`)

    field.setText(`Value ${index + 1}`)
    field.addToPage(pages[Math.floor(index / perPage)], {
      x: 24,
      y: 540 - (index % perPage) * 48,
      width: 320,
      height: 24,
    })
  }

  form.updateFieldAppearances(font)

  return new Uint8Array(await document.save())
}

const makeStudioPng = async () => {
  const width = 512
  const height = 512
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d")

  if (!context) throw new Error("OffscreenCanvas 2D context is unavailable.")

  context.fillStyle = "#ececec"
  context.fillRect(0, 0, width, height)
  context.fillStyle = "#345684"
  context.beginPath()
  context.arc(width / 2, height / 2, width * 0.24, 0, Math.PI * 2)
  context.fill()

  const blob = await canvas.convertToBlob({ type: "image/png" })

  return new Uint8Array(await blob.arrayBuffer())
}

const run = async () => {
  const results = []
  const source = await makeSourceImage()
  const runCase = async (group, name, fn, iterations = 5, warmup = 1) => {
    results.push(await measure(group, name, fn, iterations, warmup))
  }

  const { transcodeInWorker } = await import("/src/libs/utils/image-codec/index.ts")

  for (const format of ["webp", "jpeg", "avif", "gif", "tiff"]) {
    await runCase(
      "Image encode",
      `1200 × 800 PNG → ${format.toUpperCase()}, quality 80`,
      async () => {
        const response = await transcodeInWorker(source.png.slice(), format, 80)

        if (!response.ok) throw new Error(response.message)
      },
    )
  }

  const heicBytes = await fetchBytes("/tests/support/fixtures/sample.heic")

  await runCase(
    "Image encode",
    "HEIC → JPEG · sample.heic",
    async () => {
      const response = await transcodeInWorker(heicBytes.slice(), "jpeg", 85)

      if (!response.ok) throw new Error(response.message)
    },
    3,
    1,
  )

  const { encodeGifImage } = await import("/src/libs/utils/gif-wasm.ts")

  await runCase("Image encode", "1200 × 800 RGBA → static GIF", () =>
    encodeGifImage(source.pixels, 1200, 800, 128),
  )

  const { processImage } = await import("/src/features/image-tools/process.ts")
  const { resizeImage } = await import("/src/features/image-tools/resize-process.ts")
  const { cleanImageMetadata } = await import("/src/features/image-metadata/process.ts")
  const { generateFavicons } = await import("/src/features/favicon/process.ts")
  const { watermarkImage } = await import("/src/features/image-watermark/process.ts")
  const { convertSvgToImage } = await import("/src/features/image-tools/svg-to-image-process.ts")
  const { removeImageBackground } = await import("/src/features/image-tools/remove-background.ts")
  const pngFile = bytesToFile(source.png, "photo.png", "image/png")
  const metadataJpegFile = bytesToFile(jpegWithComment(source.jpeg), "metadata.jpg", "image/jpeg")
  const metadataPngFile = bytesToFile(pngWithTextChunk(source.png), "metadata.png", "image/png")
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">',
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0" stop-color="#1f4e79"/><stop offset="1" stop-color="#9fd3c7"/>',
    "</linearGradient></defs>",
    '<rect width="1024" height="1024" fill="url(#g)"/>',
    '<circle cx="360" cy="360" r="220" fill="#f4d35e" opacity="0.9"/>',
    '<path d="M120 760 L420 420 L640 640 L820 460 L960 760 Z" fill="#ffffff" opacity="0.8"/>',
    '<text x="80" y="120" font-size="64" fill="#ffffff">Yohaku</text>',
    "</svg>",
  ].join("")
  const svgFile = bytesToFile(svg, "drawing.svg", "image/svg+xml")
  const studioFile = bytesToFile(await makeStudioPng(), "studio.png", "image/png")
  const watermarkOptions = {
    type: "text",
    text: "Yohaku",
    position: "tiled",
    opacity: 25,
    rotation: -30,
    size: 20,
    color: "white",
    format: "jpeg",
    quality: 85,
  }

  await runCase(
    "Image tools",
    "Convert · 1200 × 800 PNG → WebP, quality 80",
    () => processImage({ mode: "convert", file: pngFile, format: "webp", quality: 80 }),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "Compress · 1200 × 800 PNG, quality 80",
    () => processImage({ mode: "compress", file: pngFile, format: undefined, quality: 80 }),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "Resize · 1200 × 800 PNG → 600 × 400 WebP",
    () =>
      resizeImage({
        file: pngFile,
        options: {
          width: 600,
          height: 400,
          mode: "fit",
          crop: { x: 0, y: 0, width: 1, height: 1 },
          rotate: 0,
          flipX: false,
          flipY: false,
        },
        format: "webp",
        quality: 80,
      }),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "Clean metadata · JPEG comment segment",
    () => cleanImageMetadata(metadataJpegFile),
    15,
    2,
  )
  await runCase(
    "Image tools",
    "Clean metadata · PNG tEXt chunk",
    () => cleanImageMetadata(metadataPngFile),
    15,
    2,
  )
  await runCase(
    "Image tools",
    "Favicon package · 1200 × 800 PNG → 6 icons + ZIP",
    () => generateFavicons(pngFile),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "Watermark · tiled text · 1200 × 800 PNG → JPEG",
    () => watermarkImage({ file: pngFile, logo: null, options: watermarkOptions }),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "SVG → PNG · 1024 × 1024",
    () => convertSvgToImage({ file: svgFile, format: "png", width: 1024, quality: 90 }),
    3,
    1,
  )
  await runCase(
    "Image tools",
    "Remove background · 512 × 512 studio PNG",
    () => removeImageBackground({ file: studioFile }),
    3,
    1,
  )

  const { imagesToPdfWasm } = await import("/src/libs/utils/image-pdf-wasm.ts")
  const pngImages = Array.from({ length: 10 }, () => ({ data: source.png, format: "png" }))
  const jpegImages = Array.from({ length: 10 }, () => ({ data: source.jpeg, format: "jpeg" }))

  await runCase("Images to PDF", "10 × 1200 × 800 PNG → one PDF", async () => {
    const response = await imagesToPdfWasm(pngImages, "fit")

    if (!response.ok) throw new Error(response.message)
  })
  await runCase("Images to PDF", "10 × 1200 × 800 JPEG → one PDF (passthrough)", async () => {
    const response = await imagesToPdfWasm(jpegImages, "fit")

    if (!response.ok) throw new Error(response.message)
  })

  const { vectorizeRgba } = await import("/src/libs/utils/vectorizer-wasm.ts")
  const photo1024 = makePhoto(1024, 1024)
  const photo512 = makePhoto(512, 512)
  const transparent512 = makeTransparentGraphic(512, 512)
  const flatCard512 = makeFlatCard(512, 512)

  await runCase("SVG tracing", "High · 1024 × 1024 gradient/noise photo", () =>
    vectorizeRgba(photo1024, 1024, 1024, "high"),
  )
  await runCase("SVG tracing", "Balanced · 1024 × 1024 gradient/noise photo", () =>
    vectorizeRgba(photo1024, 1024, 1024, "balanced"),
  )
  await runCase("SVG tracing", "Line · 1024 × 1024 gradient/noise photo", () =>
    vectorizeRgba(photo1024, 1024, 1024, "line"),
  )
  await runCase("SVG tracing", "High · 512 × 512 gradient/noise photo", () =>
    vectorizeRgba(photo512, 512, 512, "high"),
  )
  await runCase("SVG tracing", "High · 512 × 512 transparent graphic", () =>
    vectorizeRgba(transparent512, 512, 512, "high"),
  )
  await runCase("SVG tracing", "High · 512 × 512 flat card", () =>
    vectorizeRgba(flatCard512, 512, 512, "high"),
  )

  const { generateQrImage } = await import("/src/libs/utils/qr-wasm.ts")
  const { generateBarcodeImage } = await import("/src/libs/utils/barcode-wasm.ts")
  const { scanQrCodeImage } = await import("/src/features/qr-code/process.ts")
  const { scanBarcodeImage } = await import("/src/features/barcode/process.ts")
  const qrText = `https://example.com/${"a".repeat(100)}`
  const qrPng = await generateQrImage(qrText, false)
  const barcodePng = await generateBarcodeImage("code128", "Yohaku-2026", false)
  const qrFile = bytesToFile(qrPng, "qr.png", "image/png")
  const barcodeFile = bytesToFile(barcodePng, "barcode.png", "image/png")

  await runCase(
    "Codes",
    "QR code SVG · 128-byte payload",
    () => generateQrImage(qrText, true),
    15,
    2,
  )
  await runCase(
    "Codes",
    "Code 128 PNG · Yohaku-2026",
    () => generateBarcodeImage("code128", "Yohaku-2026", false),
    15,
    2,
  )
  await runCase("Codes", "QR scan · generated PNG", () => scanQrCodeImage(qrFile), 5, 1)
  await runCase("Codes", "Code 128 scan · generated PNG", () => scanBarcodeImage(barcodeFile), 5, 1)

  const { Effect } = await import("effect")
  const { PDFDocument, StandardFonts } = await import("pdf-lib")
  const { extractPdfTextRows } = await import("/src/libs/utils/pdf/extract-text-rows.ts")
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  for (let pageNumber = 1; pageNumber <= 100; pageNumber++) {
    const page = pdf.addPage([612, 792])

    for (let row = 1; row <= 20; row++) {
      page.drawText(`Page ${pageNumber} · Row ${row} · benchmark report content`, {
        x: 40,
        y: 740 - row * 30,
        size: 10,
        font,
      })
    }
  }

  const pdfFile = new File([await pdf.save()], "benchmark.pdf", { type: "application/pdf" })
  const pdf50File = bytesToFile(
    await makeTextPdf(50, "Benchmark"),
    "benchmark-50.pdf",
    "application/pdf",
  )
  const pdf25File = bytesToFile(
    await makeTextPdf(25, "Second"),
    "benchmark-25.pdf",
    "application/pdf",
  )
  const report20File = bytesToFile(
    await makeTextPdf(20, "Report", 24),
    "report.pdf",
    "application/pdf",
  )
  const pdf50Entry = {
    id: "bench-50",
    file: pdf50File,
    name: pdf50File.name,
    size: pdf50File.size,
    pageCount: 50,
  }
  const pdf25Entry = {
    id: "bench-25",
    file: pdf25File,
    name: pdf25File.name,
    size: pdf25File.size,
    pageCount: 25,
  }
  const report20Entry = {
    id: "bench-20",
    file: report20File,
    name: report20File.name,
    size: report20File.size,
    pageCount: 20,
  }
  const mergePages = [
    ...Array.from({ length: 50 }, (_, index) => ({
      id: `first:${index + 1}`,
      fileId: pdf50Entry.id,
      pageNumber: index + 1,
    })),
    ...Array.from({ length: 25 }, (_, index) => ({
      id: `second:${index + 1}`,
      fileId: pdf25Entry.id,
      pageNumber: index + 1,
    })),
  ]

  await runCase(
    "Documents",
    "PDF text extraction · 100 pages",
    () => Effect.runPromise(extractPdfTextRows(pdfFile)),
    3,
    1,
  )

  const { mergePdfPages, splitPdf, extractPdfPages, renderPdfImages } =
    await import("/src/features/pdf-tools/process.ts")
  const { reorganizePdfFile } = await import("/src/features/pdf-reorganize/process.ts")
  const { protectPdfFile, unlockPdfFile } = await import("/src/features/pdf-protect/process.ts")
  const { processPdfAnnotate } = await import("/src/features/pdf-annotate/process.ts")
  const { processPdfFormFill, inspectPdfForm } =
    await import("/src/features/pdf-form-fill/process.ts")
  const { processPdfFormFlatten } = await import("/src/features/pdf-form-flatten/process.ts")
  const { signPdf } = await import("/src/features/pdf-sign/process.ts")
  const { convertPdfToWord } = await import("/src/features/pdf-to-word/process.ts")
  const { convertPdfToExcel } = await import("/src/features/pdf-to-excel/process.ts")
  const { convertPdfToMarkdown } = await import("/src/features/pdf-to-markdown/process.ts")
  const formFile = bytesToFile(await makeFormPdf(25), "application.pdf", "application/pdf")
  const formValues = Object.fromEntries(
    Array.from({ length: 25 }, (_, index) => [`field.${index + 1}`, `Updated ${index + 1}`]),
  )
  const signaturePng = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=",
    ),
    (character) => character.charCodeAt(0),
  )
  const signaturePlacements = Array.from({ length: 5 }, (_, index) => ({
    page: index * 10 + 1,
    png: signaturePng,
    x: 0.1,
    y: 0.1,
    width: 0.2,
    height: 0.08,
  }))
  const annotateBase = {
    pageSelection: "",
    numberStart: 1,
    skipFirstPage: false,
    numberFormat: "number-total",
    numberPosition: "bottom-center",
    numberFontSize: 12,
    numberMargin: 24,
    watermarkKind: "text",
    watermarkText: "DRAFT",
    watermarkPlacement: "single",
    watermarkOpacity: 20,
    watermarkRotation: -45,
    watermarkFontSize: 48,
    watermarkScale: 35,
  }
  const protectedOutput = await protectPdfFile({
    file: pdf50File,
    password: "benchmark-password",
    confirmation: "benchmark-password",
  })
  const protectedBytes = protectedOutput.blob
    ? await protectedOutput.blob.arrayBuffer()
    : await (await fetch(protectedOutput.url)).arrayBuffer()
  const protectedFile = new File([protectedBytes], "benchmark-50-protected.pdf", {
    type: "application/pdf",
  })

  await runCase(
    "PDF tools",
    "Merge 75 pages from two PDFs",
    () => mergePdfPages({ files: [pdf50Entry, pdf25Entry], pages: mergePages }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Split 50 pages into 10 chunks",
    () => splitPdf({ file: pdf50Entry, mode: "chunks", pagesPerFile: 5, ranges: [] }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Split 50 pages into single pages",
    () => splitPdf({ file: pdf50Entry, mode: "every", pagesPerFile: 1, ranges: [] }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Extract 10 of 50 pages",
    () =>
      extractPdfPages({
        file: pdf50Entry,
        pages: Array.from({ length: 10 }, (_, index) => index * 5 + 1),
      }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Reorganize 50 pages + rotate one",
    () =>
      reorganizePdfFile({
        file: pdf50Entry,
        pages: Array.from({ length: 50 }, (_, index) => ({
          id: `page:${index}`,
          fileId: pdf50Entry.id,
          pageNumber: 50 - index,
          rotation: index === 0 ? 90 : 0,
        })),
      }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "AES-256 protect · 50 pages",
    () =>
      protectPdfFile({
        file: pdf50File,
        password: "benchmark-password",
        confirmation: "benchmark-password",
      }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "AES-256 unlock · 50 pages",
    () => unlockPdfFile({ file: protectedFile, password: "benchmark-password" }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Page numbers · 50 pages",
    () =>
      processPdfAnnotate({
        file: pdf50File,
        pageCount: 50,
        values: { ...annotateBase, mode: "numbers" },
        logo: null,
      }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Tiled watermark · 50 pages",
    () =>
      processPdfAnnotate({
        file: pdf50File,
        pageCount: 50,
        values: {
          ...annotateBase,
          mode: "watermark",
          watermarkText: "CONFIDENTIAL",
          watermarkPlacement: "tiled",
          watermarkRotation: -30,
          watermarkFontSize: 40,
          watermarkOpacity: 15,
        },
        logo: null,
      }),
    3,
    1,
  )
  await runCase(
    "PDF tools",
    "Fill form · 25 fields",
    () => processPdfFormFill(formFile, formValues),
    5,
    1,
  )
  await runCase("PDF tools", "Inspect form · 25 fields", () => inspectPdfForm(formFile), 5, 1)
  await runCase(
    "PDF tools",
    "Flatten form · 25 fields",
    () => processPdfFormFlatten(formFile),
    5,
    1,
  )
  await runCase(
    "PDF tools",
    "Sign 5 pages of a 50-page PDF",
    () => signPdf(pdf50File, signaturePlacements),
    3,
    1,
  )
  await runCase(
    "PDF to image",
    "5 pages at 150 DPI → PNG",
    () =>
      renderPdfImages({
        file: report20Entry,
        pages: [1, 2, 3, 4, 5],
        format: "png",
        quality: 90,
        dpi: 150,
      }),
    3,
    1,
  )
  await runCase(
    "PDF to image",
    "5 pages at 150 DPI → JPEG",
    () =>
      renderPdfImages({
        file: report20Entry,
        pages: [1, 2, 3, 4, 5],
        format: "jpeg",
        quality: 85,
        dpi: 150,
      }),
    3,
    1,
  )

  await runCase("Documents", "PDF → DOCX · 20 pages", () => convertPdfToWord(report20File), 3, 1)
  await runCase("Documents", "PDF → XLSX · 20 pages", () => convertPdfToExcel(report20File), 3, 1)
  await runCase(
    "Documents",
    "PDF → Markdown · 20 pages",
    () =>
      convertPdfToMarkdown({
        file: report20File,
        recognizeScannedPages: false,
        preferAccuracy: false,
        onProgress: () => {},
      }),
    3,
    1,
  )

  const { convertMarkdownToWord } = await import("/src/features/markdown-to-word/process.ts")
  const { convertMarkdownToPdf } = await import("/src/features/markdown-to-pdf/process.ts")
  const { convertWordToMarkdown } = await import("/src/features/word-to-markdown/process.ts")
  const { convertWordToPdf } = await import("/src/features/word-to-pdf/process.ts")
  const { processPowerPointToPdf } = await import("/src/features/powerpoint-to-pdf/process.ts")
  const { processExcelToPdf } = await import("/src/features/document-tools/process.ts")
  const { convertCsvExcel } = await import("/src/features/csv-excel/process.ts")
  const { convertJsonCsv } = await import("/src/features/json-csv/process.ts")
  const { convertCsvToXlsx } = await import("/src/libs/utils/tabular-wasm.ts")
  const markdown = makeMarkdown(60)
  const word = await convertMarkdownToWord({ markdown })
  const docxFile = new File([word.blob], "notes.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  })
  const pptxBytes = await makeSlidesPptx(
    await fetchBytes("/tests/support/fixtures/pptx-to-pdf.pptx"),
    30,
  )
  const pptxFile = bytesToFile(
    pptxBytes,
    "deck.pptx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  )
  const xlsxFixtureFile = bytesToFile(
    await fetchBytes("/tests/support/fixtures/excel-to-pdf.xlsx"),
    "book.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  )
  const csv = makeCsv(2000, 8)
  const json = makeJson(2000, 8)
  const csvFile = bytesToFile(csv, "data.csv", "text/csv")
  const jsonFile = bytesToFile(json, "data.json", "application/json")
  const workbookFile = bytesToFile(
    await convertCsvToXlsx(csv, "Sheet1"),
    "data.xlsx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  )

  await runCase(
    "Documents",
    "Markdown → DOCX · 60 sections",
    () => convertMarkdownToWord({ markdown }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "Markdown → PDF · 60 sections",
    () => convertMarkdownToPdf({ markdown }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "DOCX → Markdown · 60 sections",
    () => convertWordToMarkdown(docxFile),
    3,
    1,
  )
  await runCase("Documents", "DOCX → PDF · 60 sections", () => convertWordToPdf(docxFile), 3, 1)
  await runCase("Documents", "PPTX → PDF · 30 slides", () => processPowerPointToPdf(pptxFile), 3, 1)
  await runCase(
    "Documents",
    "XLSX → PDF · 2 sheets",
    () => processExcelToPdf({ file: xlsxFixtureFile, pageSize: "a4", orientation: "landscape" }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "XLSX → PDF · 2000-row workbook",
    () => processExcelToPdf({ file: workbookFile, pageSize: "a4", orientation: "landscape" }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "CSV → XLSX · 2000 rows",
    () => convertCsvExcel({ file: csvFile, mode: "csv-to-excel" }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "XLSX → CSV · 2000 rows",
    () => convertCsvExcel({ file: workbookFile, mode: "excel-to-csv" }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "JSON → CSV · 2000 rows",
    () => convertJsonCsv({ file: jsonFile, mode: "json-to-csv" }),
    3,
    1,
  )
  await runCase(
    "Documents",
    "CSV → JSON · 2000 rows",
    () => convertJsonCsv({ file: csvFile, mode: "csv-to-json" }),
    3,
    1,
  )

  const { compressPdfFile } = await import("/src/features/pdf-compress/process.ts")
  const imagePdf = await PDFDocument.create()
  const embeddedImage = await imagePdf.embedPng(source.png)
  const imagePage = imagePdf.addPage([595, 842])

  imagePage.drawImage(embeddedImage, { x: 40, y: 200, width: 500, height: 333 })

  const imagePdfFile = new File([await imagePdf.save()], "image-benchmark.pdf", {
    type: "application/pdf",
  })

  await runCase(
    "PDF compression",
    "Lossless qpdf · 100-page text PDF",
    () => compressPdfFile({ file: pdfFile, quality: 100 }),
    3,
    1,
  )
  await runCase(
    "PDF compression",
    "Image recompression + qpdf · 1 embedded PNG",
    () => compressPdfFile({ file: imagePdfFile, quality: 80 }),
    3,
    1,
  )

  const { convertVideoToGif } = await import("/src/features/video-to-gif/process.ts")
  const { convertVideoToMp3 } = await import("/src/features/video-to-mp3/process.ts")
  const webmFile = bytesToFile(
    await fetchBytes("/tests/support/fixtures/color-frames.webm"),
    "colors.vp8.webm",
    "video/webm",
  )
  const mkvFile = bytesToFile(
    await fetchBytes("/tests/features/video-to-mp3/color-frames-with-tone.mkv"),
    "clip.with-tone.mkv",
    "video/x-matroska",
  )

  await runCase(
    "Media",
    "Video → GIF · 1.5 s clip, 240 px, 8 fps",
    () =>
      convertVideoToGif(
        webmFile,
        { startSeconds: 0.25, endSeconds: 1.5, fps: 8, width: 240 },
        () => {},
      ),
    2,
    1,
  )
  await runCase(
    "Media",
    "Video → MP3 · 0.5 s tone clip",
    () => convertVideoToMp3(mkvFile, () => {}),
    2,
    1,
  )

  window.__browserBenchResult = {
    environment: {
      userAgent: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency,
      devicePixelRatio: window.devicePixelRatio,
      crossOriginIsolated: window.crossOriginIsolated,
      timestamp: new Date().toISOString(),
    },
    results,
  }
  output.textContent = JSON.stringify(window.__browserBenchResult, null, 2)
}

run().catch((cause) => {
  window.__browserBenchError =
    cause instanceof Error ? `${cause.message}\n${cause.stack ?? ""}` : String(cause)
  output.textContent = window.__browserBenchError
})
