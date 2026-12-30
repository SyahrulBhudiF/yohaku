import { Effect, Result } from "effect"

import { ImageProcessingError } from "@/infrastructure/errors/image"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { removeBackground } from "@/libs/utils/background-removal"
import { fileBaseName } from "@/libs/utils/file"
import { readImageSize } from "@/libs/utils/image-decode"
import { detectImageFormat } from "@/libs/utils/image-codec"
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS } from "@/libs/schemas/image"

import { readHeaderEffect } from "./process"

const REMOVE_BACKGROUND_FORMATS = new Set(["png", "jpeg", "webp"])

export type ValidateRemoveBackgroundResult =
  | { readonly ok: true; readonly file: File }
  | { readonly ok: false; readonly message: string }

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

const removeBackgroundProgram = Effect.fn("ImageTool.removeBackground")(function* (
  input: RemoveBackgroundInput,
) {
  if (input.file.size > MAX_IMAGE_BYTES) {
    return yield* new ImageProcessingError({
      message: `Images can be at most ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`,
    })
  }

  const size = yield* Effect.tryPromise({
    try: () => readImageSize(input.file),
    catch: (cause) =>
      new ImageProcessingError({
        message: "Could not read this image. Try a PNG, JPEG, or WebP.",
        cause,
      }),
  })

  if (size.width * size.height > MAX_IMAGE_PIXELS) {
    return yield* new ImageProcessingError({
      message: `Use an image under ${MAX_IMAGE_PIXELS / 1_000_000} megapixels for background removal.`,
    })
  }

  const blob = yield* removeBackground(input.file)

  const outputSize = yield* Effect.tryPromise({
    try: () => readImageSize(blob),
    catch: (cause) =>
      new ImageProcessingError({
        message: "Could not read the transparent PNG.",
        cause,
      }),
  })

  return {
    blob,
    fileName: `${fileBaseName(input.file.name, "image")}-transparent.png`,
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
