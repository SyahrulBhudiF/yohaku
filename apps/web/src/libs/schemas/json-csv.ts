import { Schema } from "effect"

export const MAX_JSON_CSV_BYTES = 100 * 1024 * 1024

export const JsonCsvModeSchema = Schema.Literals(["json-to-csv", "csv-to-json"])
export type JsonCsvMode = typeof JsonCsvModeSchema.Type
export const JSON_CSV_MODES = JsonCsvModeSchema.literals

export const JsonCsvFormSchema = Schema.Struct({
  mode: JsonCsvModeSchema,
})

export type JsonCsvFormValues = typeof JsonCsvFormSchema.Type

export const JsonCsvOutputSchema = Schema.Struct({
  blob: Schema.instanceOf(Blob),
  fileName: Schema.String,
  mimeType: Schema.String,
  inputBytes: Schema.Int,
  outputBytes: Schema.Int,
  rows: Schema.Int,
  columns: Schema.Int,
})

export type JsonCsvOutput = typeof JsonCsvOutputSchema.Type
