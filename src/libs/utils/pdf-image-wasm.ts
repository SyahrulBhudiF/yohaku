import init, { decode_pdf_image, initSync } from "@/libs/wasm/pdf-image-core/pdf_image_core.js"

export interface PdfImageWasmInput {
  readonly contents: Uint8Array
  readonly compressed: boolean
  readonly width: number
  readonly height: number
  readonly color: "gray" | "rgb"
  readonly decodeParms?: {
    readonly predictor: number
    readonly colors: number
    readonly columns: number
    readonly bits: number
  }
  readonly palette?: { readonly hival: number; readonly lookup: Uint8Array }
}

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood PDF image core synchronously for Node tests. */
export const initPdfImageForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

/** Decodes one PDF image stream to RGBA pixels, or returns null when unsupported. */
export const decodePdfImage = async (
  input: PdfImageWasmInput,
): Promise<Uint8ClampedArray<ArrayBuffer> | null> => {
  try {
    await ensureReady()
    const bytes = decode_pdf_image(input.contents, {
      compressed: input.compressed,
      width: input.width,
      height: input.height,
      color: input.color,
      ...(input.decodeParms === undefined ? {} : input.decodeParms),
      ...(input.palette === undefined ? {} : { palette: input.palette }),
    })

    return new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  } catch {
    return null
  }
}
