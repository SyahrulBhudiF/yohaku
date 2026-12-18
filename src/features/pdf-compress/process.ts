import { Effect, Schema } from "effect"

import { isPdfFile } from "@/features/pdf-tools/validation"
import { PdfCompressionError, PdfInvalidFileError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { PdfProcessor } from "@/infrastructure/services/pdf-processor"
import {
  CompressPdfInputSchema,
  MAX_PDF_BYTES,
  type CompressPdfInput,
  type CompressPdfOutput,
} from "@/libs/schemas/pdf"
import { preloadPdfCompression } from "@/libs/utils/pdf/qpdf"

export const preloadPdfCompressor = (): void => {
  preloadPdfCompression()
}

const compressFile = Effect.fn("PdfCompress.file")(function* (
  file: File,
  compress: PdfProcessor["Service"]["compress"],
  password: string | undefined,
  quality: number,
) {
  if (!isPdfFile(file)) {
    return yield* new PdfInvalidFileError({ message: "Choose a PDF file." })
  }

  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    return yield* new PdfCompressionError({
      message:
        file.size === 0
          ? "This PDF is empty."
          : `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
    })
  }

  const { data, inputBytes, outputBytes, pages, recompressedImages, encrypted } = yield* compress(
    file,
    { password, quality },
  )

  return {
    blob: new Blob([data], { type: "application/pdf" }),
    fileName: `${file.name.replace(/\.pdf$/i, "")}-compressed.pdf`,
    inputBytes,
    outputBytes,
    pages,
    quality,
    recompressedImages,
    encrypted,
  } satisfies CompressPdfOutput
})

export const compressPdfFile = (input: CompressPdfInput): Promise<CompressPdfOutput> =>
  runEffect(
    Effect.gen(function* () {
      const { file, password, quality } = yield* Schema.decodeEffect(CompressPdfInputSchema)(
        input,
      ).pipe(Effect.mapError(() => new PdfInvalidFileError({ message: "Choose a PDF file." })))
      const processor = yield* PdfProcessor

      return yield* compressFile(file, processor.compress, password, quality)
    }),
  )

export const compressPdfBatch = (
  files: ReadonlyArray<File>,
  quality: number,
  run?: FileBatchRunOptions,
) =>
  runEffect(
    Effect.gen(function* () {
      const processor = yield* PdfProcessor

      return yield* processor.withBatchCompressor((compress) =>
        processFileBatch(
          files,
          "compressed-pdfs.zip",
          (file) =>
            compressFile(file, compress, undefined, quality).pipe(
              Effect.mapError((error) =>
                error._tag === "PdfPasswordError"
                  ? new PdfCompressionError({
                      message: "Compress password-protected PDFs individually.",
                    })
                  : error,
              ),
            ),
          run,
        ),
      )
    }),
  )
