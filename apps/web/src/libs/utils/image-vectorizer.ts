import { Effect } from "effect"

import { ImageProcessingError } from "@/infrastructure/errors/image"
import { MAX_VECTOR_SIDE, type VectorPreset } from "@/libs/schemas/image"
import { decodeImageData } from "@/libs/utils/image-decode"
import { vectorizeRgba } from "@/libs/utils/vectorizer-wasm"

export interface VectorizedImage {
  readonly svg: string
  readonly width: number
  readonly height: number
}

export const vectorizeImage = (
  file: File,
  preset: VectorPreset,
): Effect.Effect<VectorizedImage, ImageProcessingError> =>
  Effect.gen(function* () {
    const image = yield* Effect.tryPromise({
      try: () => decodeImageData(file, MAX_VECTOR_SIDE),
      catch: (cause) =>
        new ImageProcessingError({
          message: "Could not read this image. Try a PNG, JPEG, or WebP.",
          cause,
        }),
    })

    if (!image) {
      return yield* new ImageProcessingError({
        message: "Could not create an image canvas for this file.",
      })
    }

    const svg = yield* Effect.tryPromise({
      try: () => vectorizeRgba(image.data, image.width, image.height, preset),
      catch: (cause) => new ImageProcessingError({ message: "Could not trace this image.", cause }),
    })

    return { svg, width: image.width, height: image.height }
  })
