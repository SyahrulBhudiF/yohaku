import { Effect, Fiber } from "effect"

import { PdfTextExtractionError } from "@/infrastructure/errors/document-conversion"
import { PdfOcrError } from "@/infrastructure/errors/pdf"
import { PdfOcr } from "@/infrastructure/services/pdf-ocr"
import {
  MAX_PDF_OCR_BATCH_PAGES,
  MAX_PDF_OCR_IMAGE_SIDE,
  MAX_PDF_OCR_PAGES,
  MAX_PDF_OCR_SPEED_IMAGE_SIDE,
  type PdfOcrProgress,
  type PdfOcrQuality,
} from "@/libs/schemas/pdf"
import { extractPdfTextRows } from "./extract-text-rows"
import { groupOcrLines } from "./ocr-layout"
import { renderPdfPageToOcrBitmap } from "./pdfjs"

export interface ExtractPdfTextWithOcrOptions {
  readonly file: File
  readonly recognizeScannedPages: boolean
  readonly preferAccuracy: boolean
  readonly onProgress?: (progress: PdfOcrProgress) => void
}

export const extractPdfTextWithOcr = ({
  file,
  recognizeScannedPages,
  preferAccuracy,
  onProgress,
}: ExtractPdfTextWithOcrOptions) =>
  Effect.gen(function* () {
    const ocr = yield* PdfOcr
    const quality: PdfOcrQuality = preferAccuracy ? "accuracy" : "speed"
    let modelReady = false
    let modelPreparation: Fiber.Fiber<void, PdfOcrError> | undefined
    let scannedPageCount = 0
    const extracted = yield* extractPdfTextRows(file, {
      allowEmptyDocument: true,
      ...(recognizeScannedPages
        ? {
            onScannedPageDetected: (pageNumber: number, pageCount: number) =>
              Effect.gen(function* () {
                if (++scannedPageCount > MAX_PDF_OCR_PAGES) {
                  return yield* new PdfOcrError({
                    message: `OCR is limited to ${MAX_PDF_OCR_PAGES} scanned pages per PDF.`,
                  })
                }

                if (!modelPreparation) {
                  onProgress?.({ phase: "loading-model", pageNumber, pageCount })
                  modelPreparation = yield* Effect.forkChild(
                    ocr.prepare(quality).pipe(
                      Effect.tap(() =>
                        Effect.sync(() => {
                          modelReady = true
                        }),
                      ),
                    ),
                  )
                }
              }),
            onPageProgress: (pageNumber: number, pageCount: number) => {
              if (!modelPreparation) return
              if (pageNumber !== pageCount && pageNumber % 5 !== 0) return

              onProgress?.({
                phase: modelReady ? "scanning" : "loading-model",
                pageNumber,
                pageCount,
              })
            },
            onScannedPages: (
              pages: ReadonlyArray<import("pdfjs-dist").PDFPageProxy>,
              pageNumbers: ReadonlyArray<number>,
              pageCount: number,
            ) =>
              Effect.scoped(
                Effect.gen(function* () {
                  const pageNumber = pageNumbers[0]!
                  const pageEndNumber = pageNumbers.at(-1)!
                  const position = { pageNumber, pageEndNumber, pageCount }

                  onProgress?.({ phase: "rendering", ...position })

                  const imageSide =
                    quality === "accuracy" ? MAX_PDF_OCR_IMAGE_SIDE : MAX_PDF_OCR_SPEED_IMAGE_SIDE
                  const rendered = yield* Effect.forEach(
                    pages,
                    (page, index) =>
                      Effect.acquireRelease(
                        renderPdfPageToOcrBitmap(page, imageSide, pageNumbers[index]!),
                        (image) => Effect.sync(() => image.close()),
                      ),
                    { concurrency: MAX_PDF_OCR_BATCH_PAGES },
                  )

                  if (modelPreparation) {
                    if (!modelReady) onProgress?.({ phase: "loading-model", ...position })
                    yield* Fiber.join(modelPreparation)
                  }

                  onProgress?.({ phase: "recognizing", ...position })

                  const lines = yield* ocr.recognizePages(rendered, quality)

                  return lines.map(groupOcrLines)
                }),
              ),
          }
        : {}),
    })

    if (!extracted.pages.some((rows) => rows.length > 0)) {
      return yield* new PdfTextExtractionError({
        message: recognizeScannedPages
          ? "No readable text was found. Try a clearer or higher-resolution scan."
          : "No selectable text was found. Turn on OCR to read scanned pages.",
      })
    }

    return extracted
  })
