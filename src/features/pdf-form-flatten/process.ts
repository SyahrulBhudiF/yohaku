import { Effect, Schema } from "effect"

import { PdfFormFlattenError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { isPdfFile } from "@/features/pdf-tools/validation"
import {
  MAX_PDF_BYTES,
  PdfFormFlattenMetadataSchema,
  type PdfFormFlattenMetadata,
} from "@/libs/schemas/pdf"
import { flattenPdfFormBytes } from "./form"
import { flattenPdfFormInWorker } from "./worker-client"

export interface PdfFormFlattenOutput extends PdfFormFlattenMetadata {
  readonly blob: Blob
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
}

const validateFile = (file: File): Effect.Effect<void, PdfFormFlattenError> => {
  if (!isPdfFile(file)) {
    return Effect.fail(new PdfFormFlattenError({ message: "Choose a PDF file." }))
  }

  if (file.size === 0) {
    return Effect.fail(new PdfFormFlattenError({ message: "This PDF is empty." }))
  }

  if (file.size > MAX_PDF_BYTES) {
    return Effect.fail(
      new PdfFormFlattenError({
        message: `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
      }),
    )
  }

  return Effect.void
}

const program = (file: File) =>
  Effect.gen(function* () {
    yield* validateFile(file)
    const bytes = yield* Effect.tryPromise({
      try: () => file.arrayBuffer(),
      catch: () => new PdfFormFlattenError({ message: "Could not read this PDF." }),
    })
    const flattened = yield* Effect.tryPromise({
      try: () =>
        typeof Worker === "undefined" ? flattenPdfFormBytes(bytes) : flattenPdfFormInWorker(bytes),
      catch: (cause) =>
        cause instanceof PdfFormFlattenError
          ? cause
          : new PdfFormFlattenError({
              message: "Could not flatten this PDF. Check that it is a valid, supported form.",
            }),
    })
    const metadata: PdfFormFlattenMetadata = yield* Schema.decodeEffect(
      PdfFormFlattenMetadataSchema,
    )({ fieldCount: flattened.fieldCount, pageCount: flattened.pageCount }).pipe(
      Effect.mapError(
        () => new PdfFormFlattenError({ message: "This PDF form exceeds the supported limits." }),
      ),
    )
    const baseName = file.name.replace(/\.[^./\\]+$/, "") || "document"

    return {
      ...metadata,
      blob: new Blob([flattened.bytes], { type: "application/pdf" }),
      fileName: `${baseName}-flattened.pdf`,
      inputBytes: file.size,
      outputBytes: flattened.bytes.byteLength,
    }
  })

export const processPdfFormFlatten = (file: File): Promise<PdfFormFlattenOutput> =>
  runEffect(program(file))

export const processPdfFormFlattenBatch = (files: ReadonlyArray<File>, run?: FileBatchRunOptions) =>
  runEffect(processFileBatch(files, "flattened-pdfs.zip", program, run))
