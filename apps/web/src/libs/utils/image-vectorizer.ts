import { Effect } from "effect"

import { ImageProcessingError } from "@/infrastructure/errors/image"
import { MAX_VECTOR_SIDE, type VectorPreset } from "@/libs/schemas/image"
import { detectImageInputFormat } from "@/libs/utils/image-codec/detect"
import { decodeImageData, readFileHeader } from "@/libs/utils/image-decode"
import { vectorizeRgba } from "@/libs/utils/vectorizer-wasm"

export interface VectorizedImage {
  readonly svg: string
  readonly width: number
  readonly height: number
}

const HEIC_HEADER_BYTES = 1024

// Browsers decode most formats through createImageBitmap; HEIC needs the image
// worker's decoders when the browser has no native support.
const decodeHeicSource = async (file: File) => {
  const header = await readFileHeader(file, HEIC_HEADER_BYTES)

  if (detectImageInputFormat(header) !== "heic") {
    return null
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const { decodeImage } = await import("@/libs/utils/image-codec/decode")
  const { fitImageDataWithin } = await import("@/libs/utils/image-resize")
  const image = await decodeImage(bytes, "heic")

  if (!image) {
    return null
  }

  const fitted = fitImageDataWithin(image, MAX_VECTOR_SIDE)

  return { data: fitted.data, width: fitted.width, height: fitted.height }
}

const decodeVectorSource = async (file: File) => {
  try {
    const image = await decodeImageData(file, MAX_VECTOR_SIDE)

    if (image) {
      return image
    }
  } catch (cause) {
    const heic = await decodeHeicSource(file)

    if (!heic) {
      throw cause
    }

    return heic
  }

  return null
}

export const vectorizeImage = (
  file: File,
  preset: VectorPreset,
): Effect.Effect<VectorizedImage, ImageProcessingError> =>
  Effect.gen(function* () {
    const image = yield* Effect.tryPromise({
      try: () => decodeVectorSource(file),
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
