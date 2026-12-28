import init, { build_pdf, initSync } from "@/libs/wasm/image-pdf-core/image_pdf_core.js"

import type { ImagePdfPageSize } from "@/libs/schemas/pdf"
import type { PdfImageInput } from "./pdf/images-to-pdf"

export type ImagePdfWasmResult =
  | { readonly ok: true; readonly bytes: Uint8Array<ArrayBuffer> }
  | { readonly ok: false; readonly message: string }

let ready: Promise<unknown> | null = null

/** Initializes the Blood PDF core synchronously for Node tests. */
export const initImagePdfForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

/** Builds an image-only PDF with the Blood core. */
export const imagesToPdfWasm = async (
  images: ReadonlyArray<PdfImageInput>,
  pageSize: ImagePdfPageSize,
): Promise<ImagePdfWasmResult> => {
  try {
    ready ??= init().catch((cause: unknown) => {
      ready = null
      throw cause
    })
    await ready

    const output = build_pdf(images, pageSize)

    if (output.length === 0) {
      return { ok: false, message: "Could not create the PDF." }
    }

    return { ok: true, bytes: output }
  } catch (cause) {
    return {
      ok: false,
      message:
        cause instanceof Error
          ? cause.message
          : typeof cause === "string" && cause.length > 0
            ? cause
            : "Could not create the PDF.",
    }
  }
}
