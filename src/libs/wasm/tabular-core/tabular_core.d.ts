/* tslint:disable */
/* eslint-disable */

export interface TabularTextResult {
  readonly content: Uint8Array<ArrayBuffer>
  readonly rows: number
  readonly columns: number
}

export function convert_csv_to_json(input: Uint8Array | number[]): TabularTextResult
export function convert_json_to_csv(input: Uint8Array | number[]): TabularTextResult
export function convert_csv_to_xlsx(
  input: Uint8Array | number[],
  sheetName?: Uint8Array | number[],
): Uint8Array<ArrayBuffer>
export function convert_json_to_xlsx(input: Uint8Array | number[]): Uint8Array<ArrayBuffer>

export class WasmXlsxBook {
  readonly sheetCount: number
  constructor(bytes: Uint8Array | number[])
  sheetName(index: number): string
  sheetCsv(index: number): string
  free(): void
  [Symbol.dispose](): void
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
