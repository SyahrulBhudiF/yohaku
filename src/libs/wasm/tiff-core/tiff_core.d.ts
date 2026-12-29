/* tslint:disable */
/* eslint-disable */

export function tiff_encode(
  rgba: Uint8Array | number[],
  width: number,
  height: number,
): Uint8Array<ArrayBuffer>

export function tiff_decode(
  bytes: Uint8Array | number[],
): { readonly width: number; readonly height: number; readonly rgba: Uint8Array<ArrayBuffer> } | null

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
