import { Effect } from "effect"

import { PdfToExcelError } from "@/infrastructure/errors/document-conversion"
import { PdfInvalidFileError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { MAX_PDF_BYTES, type PdfOcrProgress } from "@/libs/schemas/pdf"
import { extractPdfTextWithOcr } from "@/libs/utils/pdf/ocr-extract"
import { isPdfFile } from "@/features/pdf-tools/validation"

export interface PdfToExcelOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
  readonly pages: number
}

export interface PdfToExcelOptions {
  readonly recognizeScannedPages?: boolean
  readonly preferAccuracy?: boolean
  readonly onProgress?: (progress: PdfOcrProgress) => void
}

const program = Effect.fn("PdfToExcel.process")(function* (
  file: File,
  options: PdfToExcelOptions = {},
) {
  if (!isPdfFile(file)) {
    return yield* new PdfInvalidFileError({ message: "Choose a PDF file." })
  }

  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    return yield* new PdfToExcelError({
      message:
        file.size === 0
          ? "This PDF is empty."
          : `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
    })
  }

  const extracted = yield* extractPdfTextWithOcr({
    file,
    recognizeScannedPages: options.recognizeScannedPages ?? false,
    preferAccuracy: options.preferAccuracy ?? false,
    ...(options.onProgress ? { onProgress: options.onProgress } : {}),
  }).pipe(Effect.mapError((error) => new PdfToExcelError({ message: error.message })))

  const blob = yield* Effect.tryPromise({
    try: async () => {
      const { createExcelBlob } = await import("./workbook")

      return await createExcelBlob(extracted)
    },
    catch: (cause) =>
      new PdfToExcelError({
        message: "Could not package the extracted rows as an Excel workbook.",
        cause,
      }),
  })

  return {
    blob,
    fileName: `${file.name.replace(/\.pdf$/i, "") || "document"}.xlsx`,
    inputBytes: file.size,
    outputBytes: blob.size,
    pages: extracted.pageCount,
  }
})

export const convertPdfToExcel = (
  file: File,
  options?: PdfToExcelOptions,
): Promise<PdfToExcelOutput> => runEffect(program(file, options))

export const convertPdfToExcelBatch = (
  files: ReadonlyArray<File>,
  options: PdfToExcelOptions = {},
  run?: FileBatchRunOptions,
) =>
  runEffect(
    processFileBatch(
      files,
      "pdf-to-excel.zip",
      (file, onProgress) => program(file, { ...options, onProgress }),
      run,
    ),
  )
