import { Schema } from "effect"

export class PdfPasswordError extends Schema.TaggedError<
  PdfPasswordError,
  { readonly brand: unique symbol }
>()("PdfPasswordError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfProcessingError extends Schema.TaggedError<
  PdfProcessingError,
  { readonly brand: unique symbol }
>()("PdfProcessingError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
  failures: Schema.optional(
    Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String, message: Schema.String })),
  ),
}) {}

export class PdfCompressionError extends Schema.TaggedError<
  PdfCompressionError,
  { readonly brand: unique symbol }
>()("PdfCompressionError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfInvalidFileError extends Schema.TaggedError<
  PdfInvalidFileError,
  { readonly brand: unique symbol }
>()("PdfInvalidFileError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfOcrError extends Schema.TaggedError<
  PdfOcrError,
  { readonly brand: unique symbol }
>()("PdfOcrError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfReorganizationError extends Schema.TaggedError<
  PdfReorganizationError,
  { readonly brand: unique symbol }
>()("PdfReorganizationError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfEncryptionError extends Schema.TaggedError<
  PdfEncryptionError,
  { readonly brand: unique symbol }
>()("PdfEncryptionError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfDecryptionError extends Schema.TaggedError<
  PdfDecryptionError,
  { readonly brand: unique symbol }
>()("PdfDecryptionError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfAnnotateError extends Schema.TaggedError<
  PdfAnnotateError,
  { readonly brand: unique symbol }
>()("PdfAnnotateError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfFormFillError extends Schema.TaggedError<
  PdfFormFillError,
  { readonly brand: unique symbol }
>()("PdfFormFillError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

export class PdfFormFlattenError extends Schema.TaggedError<
  PdfFormFlattenError,
  { readonly brand: unique symbol }
>()("PdfFormFlattenError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}
