import { Effect, Result } from "effect"

import { PdfProcessingError } from "@/infrastructure/errors/pdf"
import { ImageProcessingError } from "@/infrastructure/errors/image"
import { runEffect } from "@/infrastructure/runtime"
import { ImageProcessor } from "@/infrastructure/services/image-processor"
import { PdfProcessor } from "@/infrastructure/services/pdf-processor"
import { fileBaseName, uniqueFileName } from "@/libs/utils/file"
import { createZipWriter } from "@/libs/utils/zip"
import { interruptOnAbort } from "@/libs/utils/abort-signal"
import { detectImageInputFormat } from "@/libs/utils/image-codec"
import { jpegComponents, jpegOrientation } from "@/libs/utils/image-codec/jpeg"
import type { PdfImageInput } from "@/libs/utils/pdf/images-to-pdf"
import { MAX_IMAGE_BYTES, MAX_IMAGE_FILES, MAX_IMAGE_TOTAL_BYTES } from "@/libs/schemas/image"
import type { ImagePdfMode, ImagePdfPageSize } from "@/libs/schemas/pdf"
import type { ImagePdfFileEntry } from "./store"

export interface ImageToPdfInput {
  readonly files: ReadonlyArray<ImagePdfFileEntry>
  readonly mode: ImagePdfMode
  readonly pageSize: ImagePdfPageSize
  readonly quality: number
}

export interface ImagePdfFailure {
  readonly id: string
  readonly name: string
  readonly message: string
}

export type ImagePdfRetained =
  | { readonly id: string; readonly kind: "image"; readonly image: PdfImageInput }
  | {
      readonly id: string
      readonly kind: "pdf"
      readonly baseName: string
      readonly data: Uint8Array
    }

export type ImagePdfRunOptions = {
  readonly retain?: ReadonlyArray<ImagePdfRetained>
  readonly onStart?: (id: string) => void
  readonly onPrepared?: (entry: ImagePdfRetained) => void
  readonly onSettled?: (id: string, ok: boolean) => void
  readonly signal?: AbortSignal
}

export interface ImageToPdfOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly bytes: number
  readonly inputBytes: number
  readonly images: number
  readonly pdfs: number
  readonly failures: ReadonlyArray<ImagePdfFailure>
}

const imageToPdfProgramEffect = Effect.fn("ImageToPdf.process")(function* (
  input: ImageToPdfInput,
  run: ImagePdfRunOptions = {},
) {
  if (input.files.length === 0) {
    return yield* new PdfProcessingError({ message: "Add at least one image." })
  }

  if (input.files.length > MAX_IMAGE_FILES) {
    return yield* new PdfProcessingError({
      message: `You can combine at most ${MAX_IMAGE_FILES} images at once.`,
    })
  }

  const inputBytes = input.files.reduce((total, entry) => total + entry.size, 0)

  if (inputBytes > MAX_IMAGE_TOTAL_BYTES) {
    return yield* new PdfProcessingError({
      message: `The combined images can be at most ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB.`,
    })
  }

  const processor = yield* ImageProcessor
  const pdfProcessor = yield* PdfProcessor
  const prepareImage = (
    entry: ImagePdfFileEntry,
  ): Effect.Effect<PdfImageInput, PdfProcessingError | ImageProcessingError> =>
    Effect.gen(function* () {
      if (entry.size > MAX_IMAGE_BYTES) {
        return yield* new PdfProcessingError({
          message: `${entry.name} is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
        })
      }

      const bytes = new Uint8Array(
        yield* Effect.tryPromise({
          try: () => entry.file.arrayBuffer(),
          catch: (cause) =>
            new PdfProcessingError({ message: `Could not read ${entry.name}.`, cause }),
        }),
      )
      const source = detectImageInputFormat(bytes)

      if (source === null) {
        return yield* new PdfProcessingError({
          message: `${entry.name} is not a readable image.`,
        })
      }

      if (source === "png") {
        // PNG stays byte-for-byte, preserving lossless pixels and alpha.
        return { data: bytes, format: "png" as const }
      }

      if (source === "jpeg" && jpegOrientation(bytes) === 1 && jpegComponents(bytes) === 3) {
        // Upright RGB/YCbCr JPEGs embed byte-for-byte; grayscale and CMYK JPEGs
        // are re-encoded because the PDF image object is DeviceRGB.
        return { data: bytes, format: "jpeg" as const }
      }

      const outputFormat = source === "jpeg" || source === "heic" ? "jpeg" : "png"
      const output = yield* processor.transcode(
        bytes,
        outputFormat,
        outputFormat === "jpeg" ? input.quality : 100,
      )

      return { data: output.data, format: outputFormat }
    })

  const firstBase = fileBaseName(input.files[0]!.name, "image")
  const retainedImages = new Map(
    (run.retain ?? []).flatMap((entry) =>
      entry.kind === "image" ? [[entry.id, entry.image] as const] : [],
    ),
  )
  const retainedPdfs = new Map(
    (run.retain ?? []).flatMap((entry) =>
      entry.kind === "pdf" ? [[entry.id, entry] as const] : [],
    ),
  )
  const failures: Array<ImagePdfFailure> = []
  const prepare = (entry: ImagePdfFileEntry) =>
    Effect.gen(function* () {
      const kept = retainedImages.get(entry.id)

      if (kept) {
        run.onSettled?.(entry.id, true)

        return kept
      }

      run.onStart?.(entry.id)
      const result = yield* Effect.result(prepareImage(entry))

      if (Result.isFailure(result)) {
        failures.push({ id: entry.id, name: entry.name, message: result.failure.message })
        run.onSettled?.(entry.id, false)

        return null
      }

      run.onPrepared?.({ id: entry.id, kind: "image", image: result.success })
      run.onSettled?.(entry.id, true)

      return result.success
    })

  if (input.mode === "one") {
    const prepared: Array<PdfImageInput> = []

    for (const entry of input.files) {
      const image = yield* prepare(entry)

      if (image) prepared.push(image)
    }

    if (failures.length > 0) {
      return yield* new PdfProcessingError({
        message: failures.map(({ name, message }) => `${name}: ${message}`).join("\n"),
        failures,
      })
    }

    const data = yield* pdfProcessor.imagesToPdf(prepared, input.pageSize)

    return {
      blob: new Blob([data], { type: "application/pdf" }),
      fileName: input.files.length === 1 ? `${firstBase}.pdf` : `${firstBase}-images.pdf`,
      bytes: data.byteLength,
      inputBytes,
      images: input.files.length,
      pdfs: 1,
      failures: [],
    }
  }

  if (input.files.length === 1) {
    const entry = input.files[0]!

    run.onStart?.(entry.id)
    const result = yield* Effect.result(prepareImage(entry))

    if (Result.isFailure(result)) {
      run.onSettled?.(entry.id, false)

      return yield* result.failure
    }

    run.onPrepared?.({ id: entry.id, kind: "image", image: result.success })
    run.onSettled?.(entry.id, true)
    const data = yield* pdfProcessor.imagesToPdf([result.success], input.pageSize)

    return {
      blob: new Blob([data], { type: "application/pdf" }),
      fileName: uniqueFileName(`${fileBaseName(entry.name, "image")}.pdf`, new Set()),
      bytes: data.byteLength,
      inputBytes,
      images: 1,
      pdfs: 1,
      failures: [],
    }
  }

  const writer = createZipWriter()
  const used = new Set<string>()
  let pdfs = 0

  for (const entry of input.files) {
    const baseName = fileBaseName(entry.name, "image")
    const kept = retainedPdfs.get(entry.id)
    let data: Uint8Array<ArrayBuffer>

    if (kept) {
      data = kept.data as Uint8Array<ArrayBuffer>
    } else {
      const image = yield* prepare(entry)

      if (!image) continue

      const built = yield* Effect.result(pdfProcessor.imagesToPdf([image], input.pageSize))

      if (Result.isFailure(built)) {
        failures.push({ id: entry.id, name: entry.name, message: built.failure.message })
        run.onSettled?.(entry.id, false)
        continue
      }

      data = built.success
      run.onPrepared?.({ id: entry.id, kind: "pdf", baseName, data })
    }

    writer.add(uniqueFileName(`${baseName}.pdf`, used), data)
    pdfs += 1
  }

  if (pdfs === 0) {
    return yield* new PdfProcessingError({
      message: failures.map(({ name, message }) => `${name}: ${message}`).join("\n"),
      failures,
    })
  }

  const blob = writer.finish()
  const error = writer.error()

  if (error) {
    return yield* new PdfProcessingError({ message: "Could not create the PDF archive." })
  }

  return {
    blob,
    fileName: `${firstBase}-pdfs.zip`,
    bytes: blob.size,
    inputBytes,
    images: input.files.length,
    pdfs,
    failures,
  }
})

const imageToPdfProgram = (input: ImageToPdfInput, run: ImagePdfRunOptions = {}) =>
  imageToPdfProgramEffect(input, run).pipe(interruptOnAbort(run.signal))

export const processImagesToPdf = (
  input: ImageToPdfInput,
  run?: ImagePdfRunOptions,
): Promise<ImageToPdfOutput> => runEffect(imageToPdfProgram(input, run))
