import { Effect, Result } from "effect"

import { FileTooLargeError, ImageProcessingError } from "@/infrastructure/errors/image"
import { PdfProcessingError } from "@/infrastructure/errors/pdf"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { ImageProcessor } from "@/infrastructure/services/image-processor"
import { PdfProcessor } from "@/infrastructure/services/pdf-processor"
import { removeBackground } from "@/libs/utils/background-removal"
import { readFileHeader, readImageSize } from "@/libs/utils/image-decode"
import {
  detectImageFormat,
  detectImageInputFormat,
  preloadImageCodec,
} from "@/libs/utils/image-codec"
import { traceInWorker } from "@/libs/utils/image-codec/worker-client"
import { vectorizeImage } from "@/libs/utils/image-vectorizer"
import { createZipWriter } from "@/libs/utils/zip"
import { interruptOnAbort } from "@/libs/utils/abort-signal"
import type { PdfImageInput } from "@/libs/utils/pdf/images-to-pdf"
import { jpegOrientation } from "@/libs/utils/image-codec/jpeg"
import {
  IMAGE_EXTENSION,
  IMAGE_MIME,
  MAX_IMAGE_PIXELS,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  type ImageFormat,
  type ImageToolFormValues,
  type VectorPreset,
} from "@/libs/schemas/image"
import type { ImagePdfMode, ImagePdfPageSize } from "@/libs/schemas/pdf"
import type { ImagePdfFileEntry } from "./store"

export type ImageToolMode = "convert" | "compress"

export interface ProcessImageInput {
  readonly mode: ImageToolMode
  readonly file: File
  readonly format: ImageFormat | undefined
  readonly quality: number
}

export interface ProcessImageOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly mimeType: string
  readonly originalBytes: number
  readonly resultBytes: number
}

const fileBaseName = (name: string) => name.replace(/\.[^./\\]+$/, "") || "image"
const REMOVE_BACKGROUND_FORMATS = new Set(["png", "jpeg", "webp"])

export type ValidateRemoveBackgroundResult =
  | { readonly ok: true; readonly file: File }
  | { readonly ok: false; readonly message: string }

const readHeaderEffect = (file: File, length: number) =>
  Effect.tryPromise({
    try: () => readFileHeader(file, length),
    catch: () => new ImageProcessingError({ message: `Could not read ${file.name}.` }),
  })

const validateRemoveBackgroundProgram = (
  file: File,
): Effect.Effect<ValidateRemoveBackgroundResult> =>
  Effect.gen(function* () {
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        message: `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
      }
    }

    const header = yield* readHeaderEffect(file, 16).pipe(Effect.result)

    if (Result.isFailure(header)) {
      return { ok: false, message: "Could not read this image." }
    }

    const format = detectImageFormat(header.success)

    if (!format || !REMOVE_BACKGROUND_FORMATS.has(format)) {
      return { ok: false, message: "Use a PNG, JPEG, or WebP image." }
    }

    return { ok: true, file }
  })

export const validateRemoveBackgroundFile = (file: File): Promise<ValidateRemoveBackgroundResult> =>
  runEffect(validateRemoveBackgroundProgram(file))

export interface PrepareImageFilesInput {
  readonly files: ReadonlyArray<File>
  readonly existingFileCount: number
  readonly existingTotalBytes: number
}

export interface PreparedImageFiles {
  readonly accepted: ReadonlyArray<File>
  readonly errors: ReadonlyArray<string>
}

/** Validates a batch of images for the image-to-PDF tool. */
const prepareImageFilesProgram = (
  input: PrepareImageFilesInput,
): Effect.Effect<PreparedImageFiles> =>
  Effect.gen(function* () {
    const accepted: Array<File> = []
    const errors: Array<string> = []
    let total = input.existingTotalBytes

    for (const file of input.files) {
      if (input.existingFileCount + accepted.length >= MAX_IMAGE_FILES) {
        errors.push(`You can combine at most ${MAX_IMAGE_FILES} images at once.`)
        break
      }

      if (file.size > MAX_IMAGE_BYTES) {
        errors.push(`${file.name} is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`)
        continue
      }

      if (total + file.size > MAX_IMAGE_TOTAL_BYTES) {
        errors.push(`The combined images can be at most ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB.`)
        continue
      }

      const header = yield* readHeaderEffect(file, 64).pipe(Effect.result)

      if (Result.isFailure(header)) {
        errors.push(`Could not read ${file.name}.`)
        continue
      }

      if (detectImageInputFormat(header.success) === null) {
        errors.push(`${file.name} is not a readable image.`)
        continue
      }

      accepted.push(file)
      total += file.size
    }

    return { accepted, errors }
  })

export const prepareImageFiles = (input: PrepareImageFilesInput): Promise<PreparedImageFiles> =>
  runEffect(prepareImageFilesProgram(input))

const program = (input: ProcessImageInput) =>
  Effect.gen(function* () {
    if (input.file.size > MAX_IMAGE_BYTES) {
      return yield* new FileTooLargeError({
        message: `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
        maxBytes: MAX_IMAGE_BYTES,
      })
    }

    const processor = yield* ImageProcessor
    const bytes = new Uint8Array(
      yield* Effect.tryPromise({
        try: () => input.file.arrayBuffer(),
        catch: () => new ImageProcessingError({ message: "Could not read this image." }),
      }),
    )
    const source = detectImageInputFormat(bytes)
    const format =
      input.format ??
      (source === "heic" ? "jpeg" : source) ??
      (yield* processor.detectFormat(bytes))

    const output = yield* processor.transcode(bytes, format, input.quality)
    // Re-encoding an already optimized file can inflate it, especially a
    // palette PNG that is expanded to RGBA. A compressor must not return a
    // larger file when the format is unchanged. The worker owns `bytes` now,
    // so re-read the file when the original wins.
    const keepOriginal =
      input.mode === "compress" &&
      source !== null &&
      source !== "heic" &&
      output.format === source &&
      output.data.byteLength >= input.file.size
    const data = keepOriginal
      ? new Uint8Array(
          yield* Effect.tryPromise({
            try: () => input.file.arrayBuffer(),
            catch: () => new ImageProcessingError({ message: "Could not read this image." }),
          }),
        )
      : output.data
    const outputFormat = keepOriginal && source !== null ? source : output.format
    const mimeType = IMAGE_MIME[outputFormat]
    const suffix = input.mode === "compress" ? "-compressed" : ""

    return {
      blob: new Blob([data], { type: mimeType }),
      fileName: `${fileBaseName(input.file.name)}${suffix}.${IMAGE_EXTENSION[outputFormat]}`,
      mimeType,
      originalBytes: input.file.size,
      resultBytes: data.byteLength,
    }
  })

export const processImage = (input: ProcessImageInput): Promise<ProcessImageOutput> =>
  runEffect(program(input))

const previewProgram = (file: File) =>
  Effect.gen(function* () {
    const bytes = new Uint8Array(
      yield* Effect.tryPromise({
        try: () => file.arrayBuffer(),
        catch: () => new ImageProcessingError({ message: "Could not read this image." }),
      }),
    )

    if (detectImageInputFormat(bytes) !== "heic") {
      return null
    }

    const processor = yield* ImageProcessor
    const output = yield* processor.transcode(bytes, "jpeg", 85, 512, true)

    return new Blob([output.data], { type: "image/jpeg" })
  })

export const createImagePreview = (file: File): Promise<Blob | null> =>
  runEffect(previewProgram(file))

export interface ProcessImageToolInput {
  readonly mode: ImageToolMode
  readonly file: File
  readonly format: ImageToolFormValues["format"]
  readonly quality: number
}

export const preloadImageToolFormat = (format: ImageToolFormValues["format"]) => {
  if (format !== "original" && format !== "svg") {
    preloadImageCodec(format)
  }
}

export const processImageToolEffect = (input: ProcessImageToolInput) => {
  if (input.format === "svg") {
    return Effect.gen(function* () {
      const output = yield* vectorizeImageProgram({ file: input.file, preset: "high" })

      return {
        blob: output.blob,
        fileName: output.fileName,
        mimeType: output.mimeType,
        originalBytes: output.inputBytes,
        resultBytes: output.bytes,
      }
    })
  }

  return program({
    mode: input.mode,
    file: input.file,
    format: input.format === "original" ? undefined : input.format,
    quality: input.quality,
  })
}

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

const imageBaseName = (name: string) => name.replace(/\.[^./\\]+$/, "") || "image"

const uniquePdfName = (base: string, used: Set<string>) => {
  let name = `${base}.pdf`
  let suffix = 2

  while (used.has(name)) {
    name = `${base}-${suffix}.pdf`
    suffix++
  }

  used.add(name)

  return name
}

const imageToPdfProgram = (input: ImageToPdfInput, run: ImagePdfRunOptions = {}) =>
  Effect.gen(function* () {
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
            catch: () => new PdfProcessingError({ message: `Could not read ${entry.name}.` }),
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

        if (source === "jpeg" && jpegOrientation(bytes) === 1) {
          // Most JPEGs are already upright; embed them byte-for-byte.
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

    const firstBase = imageBaseName(input.files[0]!.name)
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
      const image = yield* prepareImage(input.files[0]!)
      const data = yield* pdfProcessor.imagesToPdf([image], input.pageSize)

      return {
        blob: new Blob([data], { type: "application/pdf" }),
        fileName: uniquePdfName(imageBaseName(input.files[0]!.name), new Set()),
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
      const baseName = imageBaseName(entry.name)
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

      writer.add(uniquePdfName(baseName, used), data)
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
  }).pipe(interruptOnAbort(run.signal))

export const processImagesToPdf = (
  input: ImageToPdfInput,
  run?: ImagePdfRunOptions,
): Promise<ImageToPdfOutput> => runEffect(imageToPdfProgram(input, run))

export interface RemoveBackgroundInput {
  readonly file: File
}

export interface RemoveBackgroundOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly mimeType: string
  readonly bytes: number
  readonly inputBytes: number
  readonly width: number
  readonly height: number
}

const removeBackgroundProgram = (input: RemoveBackgroundInput) =>
  Effect.gen(function* () {
    if (input.file.size > MAX_IMAGE_BYTES) {
      return yield* new ImageProcessingError({
        message: `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
      })
    }

    const size = yield* Effect.tryPromise({
      try: () => readImageSize(input.file),
      catch: () =>
        new ImageProcessingError({
          message: "Could not read this image. Try a PNG, JPEG, or WebP.",
        }),
    })

    if (size.width * size.height > MAX_IMAGE_PIXELS) {
      return yield* new ImageProcessingError({
        message: "Use an image under 24 megapixels for background removal.",
      })
    }

    const blob = yield* removeBackground(input.file)

    const outputSize = yield* Effect.tryPromise({
      try: () => readImageSize(blob),
      catch: () =>
        new ImageProcessingError({
          message: "Could not read the transparent PNG.",
        }),
    })

    return {
      blob,
      fileName: `${fileBaseName(input.file.name)}-transparent.png`,
      mimeType: "image/png",
      bytes: blob.size,
      inputBytes: input.file.size,
      width: outputSize.width,
      height: outputSize.height,
    }
  })

export const removeImageBackground = (
  input: RemoveBackgroundInput,
): Promise<RemoveBackgroundOutput> => runEffect(removeBackgroundProgram(input))

export const removeImageBackgroundBatch = (files: ReadonlyArray<File>, run?: FileBatchRunOptions) =>
  runEffect(
    processFileBatch(
      files,
      "transparent-images.zip",
      (file) =>
        Effect.gen(function* () {
          const checked = yield* validateRemoveBackgroundProgram(file)

          if (!checked.ok) return yield* new ImageProcessingError({ message: checked.message })

          return yield* removeBackgroundProgram({ file: checked.file })
        }),
      run,
    ),
  )

export interface VectorizeImageInput {
  readonly file: File
  readonly preset: VectorPreset
}

export interface VectorizeImageOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly mimeType: string
  readonly bytes: number
  readonly inputBytes: number
  readonly width: number
  readonly height: number
}

const vectorizeImageProgram = (input: VectorizeImageInput) =>
  Effect.gen(function* () {
    if (input.file.size > MAX_IMAGE_BYTES) {
      return yield* new ImageProcessingError({
        message: `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
      })
    }

    const size = yield* Effect.tryPromise({
      try: () => readImageSize(input.file),
      catch: () =>
        new ImageProcessingError({
          message: "Could not read this image. Try a PNG, JPEG, or WebP.",
        }),
    })

    if (size.width * size.height > MAX_IMAGE_PIXELS) {
      return yield* new ImageProcessingError({
        message: "Use an image under 24 megapixels for SVG tracing.",
      })
    }

    let traced

    if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
      const response = yield* Effect.tryPromise({
        try: () => traceInWorker(input.file, input.preset),
        catch: () => new ImageProcessingError({ message: "Could not reach the SVG worker." }),
      })

      if (!response.ok) {
        return yield* new ImageProcessingError({ message: response.message })
      }

      traced = response.image
    } else {
      traced = yield* vectorizeImage(input.file, input.preset)
    }

    const blob = new Blob([traced.svg], { type: "image/svg+xml" })

    return {
      blob,
      fileName: `${fileBaseName(input.file.name)}.svg`,
      mimeType: "image/svg+xml",
      bytes: blob.size,
      inputBytes: input.file.size,
      width: traced.width,
      height: traced.height,
    }
  })

export const vectorizeImageToSvg = (input: VectorizeImageInput): Promise<VectorizeImageOutput> =>
  runEffect(vectorizeImageProgram(input))
