import { Schema } from "effect"

export class JsonCsvError extends Schema.TaggedError<
  JsonCsvError,
  { readonly brand: unique symbol }
>()("JsonCsvError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}
