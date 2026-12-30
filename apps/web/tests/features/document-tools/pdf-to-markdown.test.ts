import { createRequire } from "node:module"

import type { OcrResult } from "@paddleocr/paddleocr-js"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { convertPdfToMarkdown } from "@/features/pdf-to-markdown/process"
import { MAX_PDF_OCR_PAGES, type PdfOcrProgress } from "@/libs/schemas/pdf"

vi.mock("pdfjs-dist", () => import("pdfjs-dist/legacy/build/pdf.mjs"))
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs"),
}))

const { createWorkerOcr, predict } = vi.hoisted(() => {
  const predict = vi.fn<() => Promise<Pick<OcrResult, "items">[]>>()
  const dispose = vi.fn<() => void>()

  return {
    createWorkerOcr: vi.fn<() => Promise<{ predict: typeof predict; dispose: typeof dispose }>>(
      async () => ({ predict, dispose }),
    ),
    predict,
  }
})

vi.mock("@paddleocr/paddleocr-js", () => ({ createWorkerOcr }))

const { createCanvas } = createRequire(import.meta.resolve("pdfjs-dist"))("@napi-rs/canvas") as {
  createCanvas: (width: number, height: number) => HTMLCanvasElement
}

const convert = (
  file: File,
  recognizeScannedPages = false,
  onProgress = vi.fn<(progress: PdfOcrProgress) => void>(),
) => convertPdfToMarkdown({ file, recognizeScannedPages, preferAccuracy: false, onProgress })

const asFile = async (pdf: PDFDocument) =>
  new File([new Uint8Array(await pdf.save())], "Meeting.PDF", { type: "application/pdf" })

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe("PDF to Markdown process", () => {
  it("exports selectable PDF text with page breaks, columns, and bullets without starting OCR", async () => {
    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    const first = pdf.addPage([320, 200])

    first.drawText("Item", { font, x: 20, y: 150, size: 12 })
    first.drawText("Count", { font, x: 200, y: 150, size: 12 })
    first.drawText("• Café inventory", { font, x: 20, y: 100, size: 12 })
    pdf.addPage([320, 200]).drawText("Second page", { font, x: 20, y: 150, size: 12 })

    const file = await asFile(pdf)
    const progress = vi.fn<(progress: PdfOcrProgress) => void>()
    const output = await convert(file, true, progress)
    const markdown =
      "## Page 1\n\nItem    |    Count\n- Café inventory\n\n---\n\n## Page 2\n\nSecond page"

    expect(output).toMatchObject({
      fileName: "Meeting.md",
      text: markdown,
      inputBytes: file.size,
      outputBytes: Buffer.byteLength(markdown),
    })
    expect(output.blob.type).toBe("text/markdown;charset=utf-8")
    expect(await output.blob.text()).toBe(markdown)
    expect(createWorkerOcr).not.toHaveBeenCalled()
    expect(predict).not.toHaveBeenCalled()
    expect(progress).not.toHaveBeenCalled()
  })

  it("places OCR text on the non-text page and closes its rendered bitmap", async () => {
    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)

    pdf.addPage([320, 200]).drawText("First selectable page", { font, x: 20, y: 150 })
    pdf.addPage([144, 72]).drawRectangle({ width: 144, height: 72, color: rgb(0, 0, 0) })
    pdf.addPage([320, 200]).drawText("Last selectable page", { font, x: 20, y: 150 })

    const close = vi.fn<() => void>()
    const createImageBitmap = vi.fn<
      (canvas: HTMLCanvasElement) => Promise<Pick<ImageBitmap, "width" | "height" | "close">>
    >(async (canvas) => ({
      width: canvas.width,
      height: canvas.height,
      close,
    }))

    vi.stubGlobal("window", {
      document: { createElement: () => createCanvas(1, 1) },
      requestAnimationFrame: (callback: FrameRequestCallback) =>
        setTimeout(() => callback(performance.now()), 0),
    })
    vi.stubGlobal("createImageBitmap", createImageBitmap)
    predict.mockResolvedValueOnce([
      {
        items: [
          {
            text: "Recognized line",
            poly: [
              [5, 5],
              [90, 5],
              [90, 20],
              [5, 20],
            ],
            score: 0.99,
          },
        ],
      },
    ])

    const progress = vi.fn<(progress: PdfOcrProgress) => void>()
    const output = await convert(await asFile(pdf), true, progress)

    expect(await output.blob.text()).toBe(
      "## Page 1\n\nFirst selectable page\n\n---\n\n## Page 2\n\nRecognized line\n\n---\n\n## Page 3\n\nLast selectable page",
    )
    expect(createWorkerOcr).toHaveBeenCalledTimes(1)
    expect(createImageBitmap).toHaveBeenCalledTimes(1)
    expect(predict).toHaveBeenCalledTimes(1)
    expect(predict).toHaveBeenCalledWith([{ width: 300, height: 150, close }], {
      textRecScoreThresh: 0.45,
    })
    expect(progress).toHaveBeenCalledWith({
      phase: "recognizing",
      pageNumber: 2,
      pageEndNumber: 2,
      pageCount: 3,
    })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it("rejects a non-text PDF when OCR is disabled", async () => {
    const pdf = await PDFDocument.create()

    pdf.addPage()

    await expect(convert(await asFile(pdf))).rejects.toMatchObject({
      _tag: "PdfToMarkdownError",
      message: "No selectable text was found. Turn on OCR to read scanned pages.",
    })
    expect(createWorkerOcr).not.toHaveBeenCalled()
  })

  it("rejects non-PDF, empty PDF, and malformed PDF inputs", async () => {
    for (const [file, tag, message] of [
      [new File(["plain text"], "notes.txt"), "PdfInvalidFileError", "Choose a PDF file."],
      [new File([], "empty.pdf"), "PdfToMarkdownError", "This PDF is empty."],
      [
        new File(["not a PDF"], "broken.pdf"),
        "PdfToMarkdownError",
        "Could not read this PDF. Check that it is valid and not password protected.",
      ],
    ] as const) {
      await expect(convert(file)).rejects.toMatchObject({ _tag: tag, message })
    }
  })

  it("rejects more than the scanned-page limit before OCR prediction", async () => {
    const pdf = await PDFDocument.create()

    for (let index = 0; index <= MAX_PDF_OCR_PAGES; index++) {
      pdf.addPage([72, 72])
    }

    // Keep this case's model distinct from the speed model used by the mixed-PDF case.
    await expect(
      convertPdfToMarkdown({
        file: await asFile(pdf),
        recognizeScannedPages: true,
        preferAccuracy: true,
        onProgress: () => {},
      }),
    ).rejects.toMatchObject({
      _tag: "PdfToMarkdownError",
      message: `OCR failed: OCR is limited to ${MAX_PDF_OCR_PAGES} scanned pages per PDF.`,
    })
    expect(predict).not.toHaveBeenCalled()
  })
})
