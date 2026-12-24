import init, { WasmGifEncoder, initSync } from "@/libs/wasm/gif-core/gif_core.js"

const DEFAULT_GIF_COLORS = 128

export interface GifEncoderSession {
  readonly writeFrame: (rgba: Uint8Array | Uint8ClampedArray, delayMs: number) => void
  readonly finish: () => Uint8Array<ArrayBuffer>
  readonly free: () => void
}

let ready: Promise<unknown> | null = null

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
): Promise<GifEncoderSession> => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready

  const encoder = new WasmGifEncoder(width, height, maxColors)
  let freed = false

  return {
    writeFrame: (rgba, delayMs) => {
      const bytes =
        rgba instanceof Uint8Array
          ? rgba
          : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)

      encoder.write_frame(bytes, Math.max(2, Math.round(delayMs / 10)))
    },
    finish: () => {
      const output = encoder.finish()
      const copy = new Uint8Array(new ArrayBuffer(output.byteLength))

      copy.set(output)

      return copy
    },
    free: () => {
      if (!freed) {
        freed = true
        encoder.free()
      }
    },
  }
}
