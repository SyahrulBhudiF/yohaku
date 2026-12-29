import init, { initSync, tiff_decode, tiff_encode } from "@/libs/wasm/tiff-core/tiff_core.js"

export interface DecodedTiff {
  readonly rgba: Uint8Array<ArrayBuffer>
  readonly width: number
  readonly height: number
}

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood TIFF core synchronously for Node tests. */
export const initTiffForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

export const decodeTiffWasm = async (bytes: Uint8Array): Promise<DecodedTiff | null> => {
  await ensureReady()

  return tiff_decode(bytes)
}

export const encodeTiffWasm = async (
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Uint8Array<ArrayBuffer>> => {
  await ensureReady()
  const bytes =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)

  return tiff_encode(bytes, width, height)
}
