/* tslint:disable */
/* eslint-disable */

export interface PdfImageDecodeOptions {
  readonly compressed?: boolean
  readonly width: number
  readonly height: number
  readonly color?: "gray" | "rgb"
  readonly predictor?: number
  readonly colors?: number
  readonly columns?: number
  readonly bits?: number
  readonly palette?: { readonly hival: number; readonly lookup: Uint8Array }
}

export function decode_pdf_image(
  contents: Uint8Array | number[],
  options: PdfImageDecodeOptions,
): Uint8Array<ArrayBuffer>

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module

export function initSync(
  module: { module: BufferSource | WebAssembly.Module } | BufferSource | WebAssembly.Module,
): WebAssembly.Exports

export default function __wbg_init(
  module_or_path?:
    | { module_or_path: InitInput | Promise<InitInput> }
    | InitInput
    | Promise<InitInput>,
): Promise<WebAssembly.Exports>
