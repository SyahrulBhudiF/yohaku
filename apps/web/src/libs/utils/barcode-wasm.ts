import init, {
  initSync,
  barcode_generate,
  barcode_scan,
} from "@/libs/wasm/barcode-core/barcode_core.js"
import type { BarcodeFormat } from "@/libs/schemas/barcode"

const FORMAT_INDEX: Record<BarcodeFormat, number> = {
  code128: 0,
  ean13: 1,
  upca: 2,
}

const SCAN_FORMATS = ["Code 128", "EAN-13", "UPC-A"] as const

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood barcode core synchronously for Node tests. */
export const initBarcodeForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

export const generateBarcodeImage = async (
  format: BarcodeFormat,
  text: string,
  svg: boolean,
): Promise<Uint8Array> => {
  await ensureReady()
  const bytes = new TextEncoder().encode(text)

  return barcode_generate(FORMAT_INDEX[format], bytes, svg)
}

export interface ScannedBarcodePixels {
  readonly format: string
  readonly text: string
}

export const scanBarcodePixels = async (
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): Promise<ScannedBarcodePixels | null> => {
  await ensureReady()
  const bytes =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength)
  const result = barcode_scan(bytes, width, height)

  if (!result) return null

  return { format: SCAN_FORMATS[result.format] ?? "Barcode", text: result.text }
}
