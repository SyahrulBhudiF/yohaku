import { Effect, Result } from "effect"

import { FileTooLargeError, ImageProcessingError } from "@/infrastructure/errors/image"
import { runEffect } from "@/infrastructure/runtime"
import { ImageProcessor } from "@/infrastructure/services/image-processor"
import { fileBaseName } from "@/libs/utils/file"
import { readFileHeader } from "@/libs/utils/image-decode"
import { detectImageInputFormat, preloadImageCodec } from "@/libs/utils/image-codec"
import {
  IMAGE_EXTENSION,
  IMAGE_MIME,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  type ImageFormat,
  type ImageToolFormValues,
  type VectorPreset,
} from "@/libs/schemas/image"
import { vectorizeImageProgram } from "./vectorize"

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

export const readHeaderEffect = (file: File, length: number) =>
  Effect.tryPromise({
    try: () => readFileHeader(file, length),
    catch: (cause) => new ImageProcessingError({ message: `Could not read ${file.name}.`, cause }),
  })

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
const prepareImageFilesProgram = Effect.fn("ImageTool.prepareFiles")(function* (
  input: PrepareImageFilesInput,
) {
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

const program = Effect.fn("ImageTool.process")(function* (input: ProcessImageInput) {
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
      catch: (cause) => new ImageProcessingError({ message: "Could not read this image.", cause }),
    }),
  )
  const source = detectImageInputFormat(bytes)
  const format =
    input.format ?? (source === "heic" ? "jpeg" : source) ?? (yield* processor.detectFormat(bytes))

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
          catch: (cause) =>
            new ImageProcessingError({ message: "Could not read this image.", cause }),
        }),
      )
    : output.data
  const outputFormat = keepOriginal && source !== null ? source : output.format
  const mimeType = IMAGE_MIME[outputFormat]
  const suffix = input.mode === "compress" ? "-compressed" : ""

  return {
    blob: new Blob([data], { type: mimeType }),
    fileName: `${fileBaseName(input.file.name, "image")}${suffix}.${IMAGE_EXTENSION[outputFormat]}`,
    mimeType,
    originalBytes: input.file.size,
    resultBytes: data.byteLength,
  }
})

export const processImage = (input: ProcessImageInput): Promise<ProcessImageOutput> =>
  runEffect(program(input))

const previewProgram = Effect.fn("ImageTool.preview")(function* (file: File) {
  const bytes = new Uint8Array(
    yield* Effect.tryPromise({
      try: () => file.arrayBuffer(),
      catch: (cause) => new ImageProcessingError({ message: "Could not read this image.", cause }),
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
  readonly vectorPreset: VectorPreset
}

export const preloadImageToolFormat = (format: ImageToolFormValues["format"]) => {
  if (format !== "original" && format !== "svg") {
    preloadImageCodec(format)
  }
}

export const processImageToolEffect = (input: ProcessImageToolInput) => {
  if (input.format === "svg") {
    return Effect.gen(function* () {
      const output = yield* vectorizeImageProgram({
        file: input.file,
        preset: input.vectorPreset,
      })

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
