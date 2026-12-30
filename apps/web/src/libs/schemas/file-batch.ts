import { Schema } from "effect"

export const MAX_BATCH_FILES = 100
export const MAX_BATCH_BYTES = 500 * 1024 * 1024

export const FileBatchInputSchema = Schema.Array(Schema.instanceOf(File)).check(
  Schema.isMinLength(2),
  Schema.isMaxLength(MAX_BATCH_FILES),
)

export const FileBatchFailuresSchema = Schema.Array(
  Schema.Struct({ index: Schema.Int, name: Schema.String, message: Schema.String }),
)

const FileBatchEntrySchema = Schema.Struct({
  index: Schema.Int,
  blob: Schema.instanceOf(Blob),
  fileName: Schema.String,
})

export const FileBatchOutputSchema = Schema.Struct({
  blob: Schema.instanceOf(Blob),
  fileName: Schema.String,
  inputBytes: Schema.Int,
  outputBytes: Schema.Int,
  completed: Schema.Int,
  failures: FileBatchFailuresSchema,
  retryEntries: Schema.optional(Schema.Array(FileBatchEntrySchema)),
})

export type FileBatchOutput = typeof FileBatchOutputSchema.Type
export type FileBatchEntry = typeof FileBatchEntrySchema.Type
