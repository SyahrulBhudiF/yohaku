import { createRequire } from "node:module"

import { unzipSync } from "fflate"
import { PDFDocument, rgb } from "pdf-lib"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { renderPdfImages, type RenderPdfImagesInput } from "@/features/pdf-tools/process"
import { disposeAllPdfFiles } from "@/features/pdf-tools/thumbnails"
import { MAX_PDF_IMAGE_PAGES } from "@/libs/schemas/pdf"
import { initImageCodecs } from "../../support/image-codecs"

// Use PDF.js's Node build and its optional native canvas backend; the PDF
// parsing, rendering, image encoding, and ZIP writer all run for real.
vi.mock("pdfjs-dist", () => import("pdfjs-dist/legacy/build/pdf.mjs"))
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs"),
}))

const { createCanvas, loadImage } = createRequire(import.meta.resolve("pdfjs-dist"))(
  "@napi-rs/canvas",
) as {
  createCanvas: (width: number, height: number) => HTMLCanvasElement
  loadImage: (bytes: Buffer) => Promise<HTMLImageElement>
}

beforeAll(initImageCodecs)

beforeEach(() => {
  vi.stubGlobal("window", {
    document: { createElement: () => createCanvas(1, 1) },
    requestAnimationFrame: (callback: FrameRequestCallback) =>
      setTimeout(() => callback(performance.now()), 0),
  })
})

afterEach(() => {
  disposeAllPdfFiles()
  vi.unstubAllGlobals()
})

const createInput = async (options: Partial<Omit<RenderPdfImagesInput, "file">> = {}) => {
  const pdf = await PDFDocument.create()

  pdf.addPage([96, 48]).drawRectangle({ width: 96, height: 48, color: rgb(1, 0, 0) })
  pdf.addPage([48, 96]).drawRectangle({ width: 48, height: 96, color: rgb(0, 0, 1) })

  const file = new File([new Uint8Array(await pdf.save())], "Artwork.PDF", {
    type: "application/pdf",
  })

  return {
    file: { id: "artwork", file, name: file.name, size: file.size, pageCount: 2 },
    pages: [2],
    dpi: 150,
    format: "png",
    quality: 90,
    ...options,
  } satisfies RenderPdfImagesInput
}

const pixels = async (bytes: ArrayBuffer | Uint8Array) => {
  const image = await loadImage(Buffer.from(new Uint8Array(bytes)))
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext("2d")!

  context.drawImage(image, 0, 0)

  return {
    width: image.width,
    height: image.height,
    center: Array.from(context.getImageData(image.width / 2, image.height / 2, 1, 1).data),
  }
}

describe("PDF to image process", () => {
  it("renders the selected page to a single PNG at the requested DPI", async () => {
    const input = await createInput()
    const output = await renderPdfImages(input)
    const bytes = await output.blob.arrayBuffer()

    expect(output).toMatchObject({
      fileName: "Artwork.png",
      bytes: output.blob.size,
      inputBytes: input.file.size,
      images: 1,
      mimeType: "image/png",
      preview: { mimeType: "image/png" },
    })
    expect(output.blob.type).toBe("image/png")
    expect(Array.from(new Uint8Array(bytes, 0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    expect(await pixels(bytes)).toEqual({ width: 100, height: 200, center: [0, 0, 255, 255] })
    expect(await output.preview?.blob.arrayBuffer()).toEqual(bytes)
  })

  it("zips deduplicated WebP pages in document order and previews the first image", async () => {
    const input = await createInput({ pages: [2, 1, 2], dpi: 72, format: "webp" })
    const output = await renderPdfImages(input)
    const entries = unzipSync(new Uint8Array(await output.blob.arrayBuffer()))
    const first = entries["Artwork-page-1.webp"]!
    const second = entries["Artwork-page-2.webp"]!

    expect(output).toMatchObject({
      fileName: "Artwork-images.zip",
      bytes: output.blob.size,
      inputBytes: input.file.size,
      images: 2,
      mimeType: "application/zip",
      preview: { mimeType: "image/webp" },
    })
    expect(output.blob.type).toBe("application/zip")
    expect(Object.keys(entries)).toEqual(["Artwork-page-1.webp", "Artwork-page-2.webp"])
    expect(Buffer.from(first).toString("ascii", 8, 12)).toBe("WEBP")
    expect(Buffer.from(second).toString("ascii", 8, 12)).toBe("WEBP")

    const red = await pixels(first)
    const blue = await pixels(second)

    expect(red).toMatchObject({ width: 96, height: 48 })
    expect(blue).toMatchObject({ width: 48, height: 96 })
    expect(red.center[0]).toBeGreaterThan(240)
    expect(red.center[2]).toBeLessThan(15)
    expect(blue.center[0]).toBeLessThan(15)
    expect(blue.center[2]).toBeGreaterThan(240)
    expect(new Uint8Array(await output.preview!.blob.arrayBuffer())).toEqual(first)
  })

  it("rejects an unreadable PDF before attempting to render", async () => {
    const file = new File(["not a PDF"], "broken.pdf", { type: "application/pdf" })

    await expect(
      renderPdfImages({
        file: { id: "broken", file, name: file.name, size: file.size, pageCount: 1 },
        pages: [1],
        dpi: 72,
        format: "png",
        quality: 90,
      }),
    ).rejects.toMatchObject({ _tag: "PdfProcessingError", message: "Could not open this PDF." })
  })

  it("rejects empty, out-of-range, and over-limit page selections", async () => {
    const input = await createInput()

    for (const [pages, message] of [
      [[], "Choose at least one page."],
      [[3], "Page 3 is outside this PDF."],
      [
        Array.from({ length: MAX_PDF_IMAGE_PAGES + 1 }, (_, index) => index + 1),
        `PDF to image supports at most ${MAX_PDF_IMAGE_PAGES} pages per run.`,
      ],
    ] as const) {
      await expect(renderPdfImages({ ...input, pages })).rejects.toMatchObject({
        _tag: "PdfProcessingError",
        message,
      })
    }
  })

  it("rejects a real page that exceeds the pixel budget at 300 DPI", async () => {
    const pdf = await PDFDocument.create()

    pdf.addPage([2000, 2000])

    const file = new File([new Uint8Array(await pdf.save())], "poster.pdf", {
      type: "application/pdf",
    })

    await expect(
      renderPdfImages({
        file: { id: "poster", file, name: file.name, size: file.size, pageCount: 1 },
        pages: [1],
        dpi: 300,
        format: "png",
        quality: 90,
      }),
    ).rejects.toMatchObject({
      _tag: "PdfProcessingError",
      message: "Page 1 is too large at 300 DPI. Try a lower resolution.",
    })
  })
})
