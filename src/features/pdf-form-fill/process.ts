import { Effect, Schema } from "effect"

import { PdfFormFillError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import {
  MAX_PDF_BYTES,
  MAX_PDF_PAGES,
  PdfFormInspectionSchema,
  PdfFormValuesSchema,
  type PdfFormInspection,
  type PdfFormValues,
} from "@/libs/schemas/pdf"
import { fillPdfFormBytes, inspectPdfFormBytes } from "./form"
import { fillPdfFormInWorker, inspectPdfFormInWorker } from "./worker-client"

export interface PdfFormFillOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
}

const readFile = (file: File): Effect.Effect<ArrayBuffer, PdfFormFillError> =>
  Effect.tryPromise({
    try: () => file.arrayBuffer(),
    catch: (cause) => new PdfFormFillError({ message: "Could not read this PDF.", cause }),
  })

const processBytes = <A>(
  bytes: ArrayBuffer,
  runWorker: (
    bytes: ArrayBuffer,
  ) => Promise<
    { readonly ok: true; readonly value: A } | { readonly ok: false; readonly message: string }
  >,
  runInline: (bytes: ArrayBuffer) => Promise<A>,
): Effect.Effect<A, PdfFormFillError, never> =>
  Effect.tryPromise({
    try: async () => {
      if (typeof Worker === "undefined") return await runInline(bytes)

      const result = await runWorker(bytes)

      if (!result.ok) throw new PdfFormFillError({ message: result.message })

      return result.value
    },
    catch: (cause) =>
      cause instanceof PdfFormFillError
        ? cause
        : new PdfFormFillError({
            message:
              "Could not process this PDF form. Check that it is valid and uses a supported font.",
          }),
  })

const validateFile = (file: File): Effect.Effect<void, PdfFormFillError> => {
  if (file.size === 0) {
    return Effect.fail(new PdfFormFillError({ message: "This PDF is empty." }))
  }

  if (file.size > MAX_PDF_BYTES) {
    return Effect.fail(
      new PdfFormFillError({ message: `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.` }),
    )
  }

  return Effect.void
}

const inspectPdfFormProgram = Effect.fn("PdfFormFill.inspect")(function* (file: File) {
  yield* validateFile(file)
  const bytes = yield* readFile(file)
  const result = yield* processBytes(bytes, inspectPdfFormInWorker, inspectPdfFormBytes)
  const parsed = yield* Schema.decodeEffect(PdfFormInspectionSchema)(result).pipe(
    Effect.mapError(
      () => new PdfFormFillError({ message: "This PDF form exceeds the supported limits." }),
    ),
  )

  if (parsed.pageCount > MAX_PDF_PAGES) {
    return yield* new PdfFormFillError({
      message: `PDFs can have at most ${MAX_PDF_PAGES.toLocaleString()} pages.`,
    })
  }

  return parsed
})

export const inspectPdfForm = (file: File): Promise<PdfFormInspection> =>
  runEffect(inspectPdfFormProgram(file))

const processPdfFormFillProgram = Effect.fn("PdfFormFill.process")(function* (
  file: File,
  values: PdfFormValues,
) {
  yield* validateFile(file)
  const parsedValues = yield* Schema.decodeEffect(PdfFormValuesSchema)(values).pipe(
    Effect.mapError(
      () => new PdfFormFillError({ message: "The form contains too many or invalid values." }),
    ),
  )
  const bytes = yield* readFile(file)
  const output = yield* processBytes(
    bytes,
    (input) => fillPdfFormInWorker(input, parsedValues),
    (input) => fillPdfFormBytes(input, parsedValues),
  )
  const baseName = file.name.replace(/\.[^./\\]+$/, "") || "document"

  return {
    blob: new Blob([output], { type: "application/pdf" }),
    fileName: `${baseName}-filled.pdf`,
    inputBytes: file.size,
    outputBytes: output.byteLength,
  }
})

export const processPdfFormFill = (file: File, values: PdfFormValues): Promise<PdfFormFillOutput> =>
  runEffect(processPdfFormFillProgram(file, values))
