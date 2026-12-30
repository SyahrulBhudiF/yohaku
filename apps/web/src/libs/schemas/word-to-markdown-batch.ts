import { Schema } from "effect"

export const MAX_WORD_TO_MARKDOWN_BATCH_FILES = 100

export const WordToMarkdownBatchInputSchema = Schema.Array(Schema.instanceOf(File)).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(MAX_WORD_TO_MARKDOWN_BATCH_FILES),
)
