import { Schema } from "effect"

export class FileTooLargeError extends Schema.TaggedError<
  FileTooLargeError,
  { readonly brand: unique symbol }
>()("FileTooLargeError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
  maxBytes: Schema.Int,
}) {}

export class ImageProcessingError extends Schema.TaggedError<
  ImageProcessingError,
  { readonly brand: unique symbol }
>()("ImageProcessingError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class BatchImageError extends Schema.TaggedError<
  BatchImageError,
  { readonly brand: unique symbol }
>()("BatchImageError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
  failures: Schema.optional(
    Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String, message: Schema.String })),
  ),
}) {}
