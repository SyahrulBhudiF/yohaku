import { Schema } from "effect"

export const MAX_EXCEL_TO_PDF_BATCH_FILES = 100

export const ExcelToPdfBatchInputSchema = Schema.Struct({
  files: Schema.Array(Schema.instanceOf(File)).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(MAX_EXCEL_TO_PDF_BATCH_FILES),
  ),
  pageSize: Schema.Literals(["a4", "letter"]),
  orientation: Schema.Literals(["landscape", "portrait"]),
})
