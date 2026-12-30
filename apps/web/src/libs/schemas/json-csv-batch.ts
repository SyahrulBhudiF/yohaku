import { Schema } from "effect"

export const MAX_JSON_CSV_BATCH_FILES = 100

export const JsonCsvBatchInputSchema = Schema.Struct({
  files: Schema.Array(Schema.instanceOf(File)).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_JSON_CSV_BATCH_FILES),
  ),
  mode: Schema.Literals(["json-to-csv", "csv-to-json"]),
})
