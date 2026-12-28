import init, {
  WasmXlsxBook,
  convert_csv_to_json,
  convert_csv_to_xlsx,
  convert_json_to_csv,
  convert_json_to_xlsx,
  initSync,
} from "@/libs/wasm/tabular-core/tabular_core.js"

export interface TabularTextOutput {
  readonly content: string
  readonly rows: number
  readonly columns: number
}

export interface TabularWorkbook {
  readonly sheetCount: number
  readonly sheetName: (index: number) => string
  readonly sheetCsv: (index: number) => string
  readonly free: () => void
}

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood tabular core synchronously for Node tests. */
export const initTabularCoreForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export const convertCsvToJson = async (source: string): Promise<TabularTextOutput> => {
  await ensureReady()
  const result = convert_csv_to_json(encoder.encode(source))

  return { content: decoder.decode(result.content), rows: result.rows, columns: result.columns }
}

export const convertJsonToCsv = async (source: string): Promise<TabularTextOutput> => {
  await ensureReady()
  const result = convert_json_to_csv(encoder.encode(source))

  return { content: decoder.decode(result.content), rows: result.rows, columns: result.columns }
}

export const convertCsvToXlsx = async (source: string, sheetName: string) => {
  await ensureReady()

  return convert_csv_to_xlsx(encoder.encode(source), encoder.encode(sheetName))
}

export const convertJsonToXlsx = async (source: string) => {
  await ensureReady()

  return convert_json_to_xlsx(encoder.encode(source))
}

export const openXlsxWorkbook = async (bytes: Uint8Array): Promise<TabularWorkbook> => {
  await ensureReady()
  const book = new WasmXlsxBook(bytes)
  let freed = false

  return {
    sheetCount: book.sheetCount,
    sheetName: (index) => book.sheetName(index),
    sheetCsv: (index) => book.sheetCsv(index),
    free: () => {
      if (!freed) {
        freed = true
        book.free()
      }
    },
  }
}
