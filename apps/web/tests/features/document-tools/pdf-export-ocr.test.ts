import { createRequire } from "node:module"

import type { OcrResult } from "@paddleocr/paddleocr-js"
import { unzipSync, strFromU8 } from "fflate"
import { PDFDocument, rgb, StandardFonts } from "pdf-lib"
import * as XLSX from "xlsx"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { convertPdfToExcel } from "@/features/pdf-to-excel/process"
import { convertPdfToWord } from "@/features/pdf-to-word/process"
import type { PdfOcrProgress } from "@/libs/schemas/pdf"
import { initTabularCore } from "../../support/tabular"

beforeAll(initTabularCore)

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

const scannedPdf = async () => {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  pdf.addPage([320, 200]).drawText("Selectable page", { font, x: 20, y: 150 })
  pdf.addPage([144, 72]).drawRectangle({ width: 144, height: 72, color: rgb(0, 0, 0) })

  return new File([new Uint8Array(await pdf.save())], "Scanned.PDF", {
    type: "application/pdf",
  })
}

const scannedOnlyPdf = async () => {
  const pdf = await PDFDocument.create()

  pdf.addPage([144, 72]).drawRectangle({ width: 144, height: 72, color: rgb(0, 0, 0) })

  return new File([new Uint8Array(await pdf.save())], "Scanned.PDF", {
    type: "application/pdf",
  })
}

const stubBitmap = () => {
  const close = vi.fn<() => void>()
  const createImageBitmap = vi.fn<
    (canvas: HTMLCanvasElement) => Promise<Pick<ImageBitmap, "width" | "height" | "close">>
  >(async (canvas) => ({ width: canvas.width, height: canvas.height, close }))

  vi.stubGlobal("window", {
    document: { createElement: () => createCanvas(1, 1) },
    requestAnimationFrame: (callback: FrameRequestCallback) =>
      setTimeout(() => callback(performance.now()), 0),
  })
  vi.stubGlobal("createImageBitmap", createImageBitmap)

  return { close, createImageBitmap }
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe("PDF to Word and Excel OCR", () => {
  it("adds recognized scanned text to both Word and Excel exports and reports progress", async () => {
    const file = await scannedPdf()
    const progress = vi.fn<(progress: PdfOcrProgress) => void>()

    predict.mockResolvedValue([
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

    const { close, createImageBitmap } = stubBitmap()
    const word = await convertPdfToWord(file, {
      recognizeScannedPages: true,
      preferAccuracy: false,
      onProgress: progress,
    })
    const wordXml = strFromU8(
      unzipSync(new Uint8Array(await word.blob.arrayBuffer()))["word/document.xml"]!,
    )

    expect(wordXml).toContain("Selectable page")
    expect(wordXml).toContain("Recognized line")
    expect(progress).toHaveBeenCalledWith({
      phase: "recognizing",
      pageNumber: 2,
      pageEndNumber: 2,
      pageCount: 2,
    })
    expect(createImageBitmap).toHaveBeenCalledTimes(1)
    expect(close).toHaveBeenCalledTimes(1)
    expect(predict).toHaveBeenCalledTimes(1)

    vi.clearAllMocks()
    stubBitmap()
    const excel = await convertPdfToExcel(file, {
      recognizeScannedPages: true,
      preferAccuracy: false,
    })
    const workbook = XLSX.read(await excel.blob.arrayBuffer(), { type: "array" })

    expect(workbook.SheetNames).toEqual(["Page 1", "Page 2"])
    expect(workbook.Sheets["Page 1"]?.A1?.v).toBe("Selectable page")
    expect(workbook.Sheets["Page 2"]?.A1?.v).toBe("Recognized line")
    expect(predict).toHaveBeenCalledTimes(1)
  })

  it("rejects scanned PDFs with a clear OCR hint when recognition is off", async () => {
    const file = await scannedOnlyPdf()

    await expect(convertPdfToWord(file)).rejects.toMatchObject({
      _tag: "PdfToWordError",
      message: "No selectable text was found. Turn on OCR to read scanned pages.",
    })
    await expect(convertPdfToExcel(file)).rejects.toMatchObject({
      _tag: "PdfToExcelError",
      message: "No selectable text was found. Turn on OCR to read scanned pages.",
    })
    expect(predict).not.toHaveBeenCalled()
  })
})
