import type { AnimatedImage, AnimationFrame } from "./animation"
import { isWithinAnimationLimits } from "./animation"
import { createGifDecoder, createGifEncoder, encodeGifImage } from "@/libs/utils/gif-wasm"

export const decodeGifAnimation = async (input: Uint8Array): Promise<AnimatedImage | null> => {
  const decoder = await createGifDecoder(input)

  if (!decoder) {
    return null
  }

  try {
    if (!isWithinAnimationLimits(decoder.width, decoder.height, decoder.frameCount)) {
      return null
    }

    const frames: Array<AnimationFrame> = []

    for (let index = 0; index < decoder.frameCount; index++) {
      const frame = decoder.next()

      if (!frame) {
        return null
      }

      frames.push({
        image: new ImageData(frame.rgba, decoder.width, decoder.height),
        delayMs: frame.delayMs,
      })
    }

    return { width: decoder.width, height: decoder.height, frames }
  } catch {
    return null
  } finally {
    decoder.free()
  }
}

export const encodeAnimatedWebp = async (
  animation: AnimatedImage,
  quality: number,
): Promise<Uint8Array<ArrayBuffer> | null> => {
  const { encodeAnimation } = await import("wasm-webp/dist/esm/index.js")
  const frames = animation.frames.map((frame) => ({
    data: new Uint8Array(
      frame.image.data.buffer,
      frame.image.data.byteOffset,
      frame.image.data.byteLength,
    ),
    duration: frame.delayMs,
    config: { lossless: 0, quality },
  }))
  const data = await encodeAnimation(animation.width, animation.height, true, frames)

  return data ? new Uint8Array(data) : null
}

export const encodeGifAnimation = async (
  animation: AnimatedImage,
  quality: number,
): Promise<Uint8Array<ArrayBuffer>> => {
  const colors = Math.max(2, Math.min(256, Math.round((quality / 100) * 256)))
  const encoder = await createGifEncoder(animation.width, animation.height, colors, true)

  try {
    for (const frame of animation.frames) {
      encoder.writeFrame(frame.image.data, frame.delayMs)
    }

    return encoder.finish()
  } finally {
    encoder.free()
  }
}

export const transcodeGif = async (
  input: Uint8Array,
  format: "gif" | "webp",
  quality: number,
): Promise<Uint8Array<ArrayBuffer> | null> => {
  const animation = await decodeGifAnimation(input)

  if (!animation) {
    return null
  }

  return format === "webp"
    ? encodeAnimatedWebp(animation, quality)
    : encodeGifAnimation(animation, quality)
}

export const decodeGif = async (buffer: ArrayBuffer): Promise<ImageData | null> => {
  const decoder = await createGifDecoder(new Uint8Array(buffer), {
    maxFrames: 10_000,
    maxPixels: 100_000_000,
  })

  if (!decoder) {
    return null
  }

  try {
    const frame = decoder.next()

    return frame ? new ImageData(frame.rgba, decoder.width, decoder.height) : null
  } catch {
    return null
  } finally {
    decoder.free()
  }
}

export const encodeGif = async (
  image: ImageData,
  quality: number,
): Promise<Uint8Array<ArrayBuffer>> => {
  const colors = Math.max(2, Math.min(256, Math.round((quality / 100) * 256)))

  return encodeGifImage(image.data, image.width, image.height, colors)
}
