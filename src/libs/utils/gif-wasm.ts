import init, {
  WasmGifDecoder,
  WasmGifEncoder,
  encode_gif_image,
  initSync,
} from "@/libs/wasm/gif-core/gif_core.js"

const DEFAULT_GIF_COLORS = 128

export interface GifEncoderSession {
  readonly writeFrame: (rgba: Uint8Array | Uint8ClampedArray, delayMs: number) => void
  readonly finish: () => Uint8Array<ArrayBuffer>
  readonly free: () => void
}

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood GIF core synchronously for Node tests. */
export const initGifCoreForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

/** Creates a streaming animated GIF89a encoder backed by `packages/gif-core`. */
export const createGifEncoder = async (
  width: number,
  height: number,
  maxColors = DEFAULT_GIF_COLORS,
  large = false,
): Promise<GifEncoderSession> => {
  await ensureReady()

  const encoder = new WasmGifEncoder(width, height, maxColors, large)
  let freed = false

  return {
    writeFrame: (rgba, delayMs) => {
      const bytes =
        rgba instanceof Uint8Array
          ? rgba
          : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)

      encoder.write_frame(bytes, Math.max(2, Math.round(delayMs / 10)))
    },
    finish: () => encoder.finish(),
    free: () => {
      if (!freed) {
        freed = true
        encoder.free()
      }
    },
  }
}

export interface GifDecoderSession {
  readonly width: number
  readonly height: number
  readonly frameCount: number
  readonly next: () => {
    readonly rgba: Uint8ClampedArray<ArrayBuffer>
    readonly delayMs: number
  } | null
  readonly free: () => void
}

/** Encodes one RGBA frame as a static GIF89a backed by `packages/gif-core`. */
export const encodeGifImage = async (
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  maxColors = DEFAULT_GIF_COLORS,
): Promise<Uint8Array<ArrayBuffer>> => {
  await ensureReady()
  const bytes =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)

  return encode_gif_image(bytes, width, height, maxColors)
}

/** Creates a streaming GIF decoder backed by `packages/gif-core`. */
export const createGifDecoder = async (
  bytes: Uint8Array,
  options?: { readonly maxFrames?: number; readonly maxPixels?: number },
): Promise<GifDecoderSession | null> => {
  await ensureReady()
  let decoder: WasmGifDecoder

  try {
    decoder = new WasmGifDecoder(
      bytes,
      options?.maxFrames ?? 600,
      options?.maxPixels ?? 100_000_000,
    )
  } catch {
    return null
  }

  let freed = false

  return {
    width: decoder.width,
    height: decoder.height,
    frameCount: decoder.frameCount,
    next: () => {
      const frame = decoder.next()

      if (!frame) {
        return null
      }

      const delayMs = Math.max(10, frame.delay_cs > 0 ? frame.delay_cs * 10 : 100)

      return { rgba: frame.rgba, delayMs }
    },
    free: () => {
      if (!freed) {
        freed = true
        decoder.free()
      }
    },
  }
}
