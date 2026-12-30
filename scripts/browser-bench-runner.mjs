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

const run = async () => {
  const results = []
  const source = await makeSourceImage()

  const { transcodeInWorker } = await import("/src/libs/utils/image-codec/index.ts")

  for (const format of ["webp", "jpeg", "avif", "gif", "tiff"]) {
    results.push(
      await measure(
        "Image encode",
        `1200 × 800 PNG → ${format.toUpperCase()}, quality 80`,
        async () => {
          const response = await transcodeInWorker(source.png.slice(), format, 80)

          if (!response.ok) throw new Error(response.message)
        },
        5,
        1,
      ),
    )
  }

  const { encodeGifImage } = await import("/src/libs/utils/gif-wasm.ts")

  results.push(
    await measure(
      "Image encode",
      "1200 × 800 RGBA → static GIF",
      () => encodeGifImage(source.pixels, 1200, 800, 128),
      5,
      1,
    ),
  )

  const { imagesToPdfWasm } = await import("/src/libs/utils/image-pdf-wasm.ts")
  const pngImages = Array.from({ length: 10 }, () => ({ data: source.png, format: "png" }))
  const jpegImages = Array.from({ length: 10 }, () => ({ data: source.jpeg, format: "jpeg" }))

  results.push(
    await measure(
      "Images to PDF",
      "10 × 1200 × 800 PNG → one PDF",
      async () => {
        const response = await imagesToPdfWasm(pngImages, "fit")

        if (!response.ok) throw new Error(response.message)
      },
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "Images to PDF",
      "10 × 1200 × 800 JPEG → one PDF (passthrough)",
      async () => {
        const response = await imagesToPdfWasm(jpegImages, "fit")

        if (!response.ok) throw new Error(response.message)
      },
      5,
      1,
    ),
  )

  const { vectorizeRgba } = await import("/src/libs/utils/vectorizer-wasm.ts")
  const photo1024 = makePhoto(1024, 1024)
  const photo512 = makePhoto(512, 512)
  const transparent512 = makeTransparentGraphic(512, 512)
  const flatCard512 = makeFlatCard(512, 512)

  results.push(
    await measure(
      "SVG tracing",
      "High · 1024 × 1024 gradient/noise photo",
      () => vectorizeRgba(photo1024, 1024, 1024, "high"),
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "SVG tracing",
      "Balanced · 1024 × 1024 gradient/noise photo",
      () => vectorizeRgba(photo1024, 1024, 1024, "balanced"),
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "SVG tracing",
      "Line · 1024 × 1024 gradient/noise photo",
      () => vectorizeRgba(photo1024, 1024, 1024, "line"),
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "SVG tracing",
      "High · 512 × 512 gradient/noise photo",
      () => vectorizeRgba(photo512, 512, 512, "high"),
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "SVG tracing",
      "High · 512 × 512 transparent graphic",
      () => vectorizeRgba(transparent512, 512, 512, "high"),
      5,
      1,
    ),
  )
  results.push(
    await measure(
      "SVG tracing",
      "High · 512 × 512 flat card",
      () => vectorizeRgba(flatCard512, 512, 512, "high"),
      5,
      1,
    ),
  )

  const { generateQrImage } = await import("/src/libs/utils/qr-wasm.ts")
  const qrText = `https://example.com/${"a".repeat(100)}`

  results.push(
    await measure(
      "Codes",
      "QR code SVG · 128-byte payload",
      () => generateQrImage(qrText, true),
      15,
      2,
    ),
  )

  const { generateBarcodeImage } = await import("/src/libs/utils/barcode-wasm.ts")

  results.push(
    await measure(
      "Codes",
      "Code 128 PNG · Yohaku-2026",
      () => generateBarcodeImage("code128", "Yohaku-2026", false),
      15,
      2,
    ),
  )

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

  results.push(
    await measure(
      "Documents",
      "PDF text extraction · 100 pages",
      () => Effect.runPromise(extractPdfTextRows(pdfFile)),
      3,
      1,
    ),
  )

  const { compressPdfFile } = await import("/src/features/pdf-compress/process.ts")
  const imagePdf = await PDFDocument.create()
  const embeddedImage = await imagePdf.embedPng(source.png)
  const imagePage = imagePdf.addPage([595, 842])

  imagePage.drawImage(embeddedImage, { x: 40, y: 200, width: 500, height: 333 })

  const imagePdfFile = new File([await imagePdf.save()], "image-benchmark.pdf", {
    type: "application/pdf",
  })

  results.push(
    await measure(
      "PDF compression",
      "lossless qpdf · 100-page text PDF",
      () => compressPdfFile({ file: pdfFile, quality: 100 }),
      3,
      1,
    ),
  )
  results.push(
    await measure(
      "PDF compression",
      "image recompression + qpdf · 1 embedded PNG",
      () => compressPdfFile({ file: imagePdfFile, quality: 80 }),
      3,
      1,
    ),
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
