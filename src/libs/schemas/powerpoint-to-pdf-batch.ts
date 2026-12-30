import { Schema } from "effect"

export const MAX_POWERPOINT_TO_PDF_BATCH_FILES = 100

export const PowerPointToPdfBatchInputSchema = Schema.Array(Schema.instanceOf(File)).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(MAX_POWERPOINT_TO_PDF_BATCH_FILES),
)
