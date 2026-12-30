import { Effect } from "effect"

import { ImageProcessingError } from "@/infrastructure/errors/image"
import { runEffect } from "@/infrastructure/runtime"
import { fileBaseName } from "@/libs/utils/file"
import { readImageSize } from "@/libs/utils/image-decode"
import { traceInWorker } from "@/libs/utils/image-codec/worker-client"
import { vectorizeImage } from "@/libs/utils/image-vectorizer"
import { MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS, type VectorPreset } from "@/libs/schemas/image"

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

export const vectorizeImageProgram = Effect.fn("ImageTool.vectorize")(function* (
  input: VectorizeImageInput,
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
      message: `Use an image under ${MAX_IMAGE_PIXELS / 1_000_000} megapixels for SVG tracing.`,
    })
  }

  let traced

  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    const response = yield* Effect.tryPromise({
      try: () => traceInWorker(input.file, input.preset),
      catch: (cause) =>
        new ImageProcessingError({ message: "Could not reach the SVG worker.", cause }),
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
    fileName: `${fileBaseName(input.file.name, "image")}.svg`,
    mimeType: "image/svg+xml",
    bytes: blob.size,
    inputBytes: input.file.size,
    width: traced.width,
    height: traced.height,
  }
})

export const vectorizeImageToSvg = (input: VectorizeImageInput): Promise<VectorizeImageOutput> =>
  runEffect(vectorizeImageProgram(input))
