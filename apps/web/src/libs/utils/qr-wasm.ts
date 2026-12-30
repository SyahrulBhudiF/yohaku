import init, { initSync, qr_generate, qr_scan } from "@/libs/wasm/qr-core/qr_core.js"

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood QR core synchronously for Node tests. */
export const initQrForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

export const generateQrImage = async (text: string, svg: boolean): Promise<Uint8Array> => {
  await ensureReady()
  const bytes = new TextEncoder().encode(text)

  return qr_generate(bytes, svg)
}

export const scanQrPixels = async (
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): Promise<string | null> => {
  await ensureReady()
  const bytes =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)

  return qr_scan(bytes, width, height)
}
