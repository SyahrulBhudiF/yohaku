/* tslint:disable */
/* eslint-disable */

export function barcode_generate(
  format: number,
  text: Uint8Array | number[],
  svg: boolean,
): Uint8Array<ArrayBuffer>

export function barcode_scan(
  rgba: Uint8Array | number[],
  width: number,
  height: number,
): { readonly format: number; readonly text: string } | null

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
