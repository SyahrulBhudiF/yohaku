import { Schema } from "effect"

import { FileBatchFailuresSchema } from "@/libs/schemas/file-batch"

export class FileBatchError extends Schema.TaggedError<
  FileBatchError,
  { readonly brand: unique symbol }
>()("FileBatchError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
  failures: Schema.optional(FileBatchFailuresSchema),
}) {}
