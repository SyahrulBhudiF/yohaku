/* tslint:disable */
/* eslint-disable */

export function convert_xlsx_to_pdf(
  bytes: Uint8Array | number[],
  page_size: string,
  orientation: string,
  font?: Uint8Array | number[],
): Uint8Array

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
