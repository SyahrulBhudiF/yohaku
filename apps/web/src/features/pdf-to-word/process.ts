import { Effect } from "effect"

import { PdfToWordError } from "@/infrastructure/errors/document-conversion"
import { PdfInvalidFileError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { MAX_PDF_BYTES, type PdfOcrProgress } from "@/libs/schemas/pdf"
import { extractPdfTextWithOcr } from "@/libs/utils/pdf/ocr-extract"
import { isPdfFile } from "@/features/pdf-tools/validation"

export interface PdfToWordOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
  readonly pages: number
}

export interface PdfToWordOptions {
  readonly recognizeScannedPages?: boolean
  readonly preferAccuracy?: boolean
  readonly onProgress?: (progress: PdfOcrProgress) => void
}

const program = Effect.fn("PdfToWord.process")(function* (
  file: File,
  options: PdfToWordOptions = {},
) {
  if (!isPdfFile(file)) {
    return yield* new PdfInvalidFileError({ message: "Choose a PDF file." })
  }

  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    return yield* new PdfToWordError({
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
  }).pipe(Effect.mapError((error) => new PdfToWordError({ message: error.message })))

  const blob = yield* Effect.tryPromise({
    try: async () => {
      const { createWordBlob } = await import("./document")

      return createWordBlob(extracted)
    },
    catch: (cause) =>
      new PdfToWordError({
        message: "Could not package the extracted text as a Word document.",
        cause,
      }),
  })

  return {
    blob,
    fileName: `${file.name.replace(/\.pdf$/i, "") || "document"}.docx`,
    inputBytes: file.size,
    outputBytes: blob.size,
    pages: extracted.pageCount,
  }
})

export const convertPdfToWord = (
  file: File,
  options?: PdfToWordOptions,
): Promise<PdfToWordOutput> => runEffect(program(file, options))

export const convertPdfToWordBatch = (
  files: ReadonlyArray<File>,
  options: PdfToWordOptions = {},
  run?: FileBatchRunOptions,
) =>
  runEffect(
    processFileBatch(
      files,
      "pdf-to-word.zip",
      (file, onProgress) => program(file, { ...options, onProgress }),
      run,
    ),
  )
