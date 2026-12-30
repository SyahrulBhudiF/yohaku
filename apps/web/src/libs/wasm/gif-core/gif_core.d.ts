/* tslint:disable */
/* eslint-disable */

export class WasmGifEncoder {
  free(): void
  [Symbol.dispose](): void
  finish(): Uint8Array<ArrayBuffer>
  constructor(width: number, height: number, max_colors: number, large?: boolean)
  write_frame(rgba: Uint8Array | number[], delay_cs: number): void
}

export class WasmGifDecoder {
  readonly width: number
  readonly height: number
  readonly frameCount: number
  constructor(bytes: Uint8Array | number[], max_frames: number, max_pixels: number | bigint)
  next(): { rgba: Uint8ClampedArray<ArrayBuffer>; delay_cs: number } | null
  free(): void
  [Symbol.dispose](): void
}

export function encode_gif_image(
  rgba: Uint8Array | number[],
  width: number,
  height: number,
  max_colors: number,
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
