/* tslint:disable */
/* eslint-disable */

export class WasmGifEncoder {
  free(): void
  [Symbol.dispose](): void
  finish(): Uint8Array<ArrayBuffer>
  constructor(width: number, height: number, max_colors: number)
  write_frame(rgba: Uint8Array | number[], delay_cs: number): void
}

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
