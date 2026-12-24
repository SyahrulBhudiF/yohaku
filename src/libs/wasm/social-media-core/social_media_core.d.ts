/* tslint:disable */
/* eslint-disable */

/**
 * Resolves public YouTube, Instagram, and Facebook video links into metadata.
 */
export class MediaResolver {
  constructor(fetch: Function)
  free(): void
  [Symbol.dispose](): void
  resolve(url: string): Promise<any>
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
