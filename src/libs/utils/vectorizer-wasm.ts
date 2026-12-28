import init, { initSync, vectorize_image } from "@/libs/wasm/vectorizer-core/vectorizer_core.js"

const PRESET_INDEX = { high: 0, balanced: 1, line: 2 } as const

export type VectorizerPreset = keyof typeof PRESET_INDEX

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood vectorizer core synchronously for Node tests. */
export const initVectorizerForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

export const vectorizeRgba = async (
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  preset: VectorizerPreset,
): Promise<string> => {
  await ensureReady()
  const bytes =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)
  const svg = vectorize_image(bytes, width, height, PRESET_INDEX[preset])

  return new TextDecoder().decode(svg)
}
