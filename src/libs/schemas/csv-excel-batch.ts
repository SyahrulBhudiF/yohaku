import { Schema } from "effect"

export const MAX_CSV_EXCEL_BATCH_FILES = 100

export const CsvExcelBatchInputSchema = Schema.Struct({
  files: Schema.Array(Schema.instanceOf(File)).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_CSV_EXCEL_BATCH_FILES),
  ),
  mode: Schema.Literals(["csv-to-excel", "excel-to-csv"]),
})
