/* tslint:disable */
/* eslint-disable */

export function build_pdf(
  images: ReadonlyArray<{ readonly data: Uint8Array; readonly format: "png" | "jpeg" }>,
  page_size: string,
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
