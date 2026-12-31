import { Schema } from "effect"

import { ImageFormatSchema, QualitySchema } from "./image"

export const MAX_PDF_BYTES = 100 * 1024 * 1024
export const MAX_PDF_TOTAL_BYTES = 250 * 1024 * 1024
export const MAX_PDF_PAGES = 5_000
export const MAX_PDF_FILES = 100
export const MAX_SPLIT_OUTPUTS = 1_000
export const MAX_PDF_IMAGE_PAGES = 2_000
export const MAX_PDF_IMAGE_PIXELS = 50_000_000
export const MAX_PDF_OCR_PAGES = 300
export const MAX_PDF_OCR_BATCH_PAGES = 8
export const MAX_PDF_OCR_IMAGE_PIXELS = 16_000_000
export const MAX_PDF_OCR_IMAGE_SIDE = 1024
export const MAX_PDF_OCR_SPEED_IMAGE_SIDE = 768
export const MAX_PDF_FORM_FIELDS = 1_000
export const MAX_PDF_FORM_FIELD_NAME_LENGTH = 1_024
export const MAX_PDF_FORM_TEXT_LENGTH = 50_000

export const DEFAULT_PDF_COMPRESS_QUALITY = 80

export const CompressPdfFormSchema = Schema.Struct({
  quality: QualitySchema,
})

export type CompressPdfFormValues = typeof CompressPdfFormSchema.Type

export const CompressPdfInputSchema = Schema.Struct({
  file: Schema.instanceOf(File),
  password: Schema.optional(Schema.String),
  quality: QualitySchema,
})

export const CompressPdfOutputSchema = Schema.Struct({
  blob: Schema.instanceOf(Blob),
  fileName: Schema.String,
  inputBytes: Schema.Int,
  outputBytes: Schema.Int,
  pages: Schema.Int,
  quality: QualitySchema,
  recompressedImages: Schema.Int,
  encrypted: Schema.Boolean,
})

export type CompressPdfInput = typeof CompressPdfInputSchema.Type
export type CompressPdfOutput = typeof CompressPdfOutputSchema.Type

export const PdfFormFlattenMetadataSchema = Schema.Struct({
  fieldCount: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_FORM_FIELDS })),
  pageCount: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_PAGES })),
})

export type PdfFormFlattenMetadata = typeof PdfFormFlattenMetadataSchema.Type
export const MIN_PDF_PASSWORD_LENGTH = 8
export const MAX_PDF_PASSWORD_LENGTH = 256

const PdfFormFieldBaseSchema = {
  name: Schema.String.check(Schema.isBetweenLength(1, MAX_PDF_FORM_FIELD_NAME_LENGTH)),
  label: Schema.String,
  value: Schema.String.check(Schema.isMaxLength(MAX_PDF_FORM_TEXT_LENGTH)),
  required: Schema.Boolean,
  readOnly: Schema.Boolean,
}

export const PdfFormFieldSchema = Schema.Union([
  Schema.Struct({
    ...PdfFormFieldBaseSchema,
    kind: Schema.Literals(["text"]),
    multiline: Schema.Boolean,
    maxLength: Schema.optional(Schema.Int.check(Schema.isGreaterThan(0))),
  }),
  Schema.Struct({ ...PdfFormFieldBaseSchema, kind: Schema.Literals(["checkbox"]) }),
  Schema.Struct({
    ...PdfFormFieldBaseSchema,
    kind: Schema.Literals(["radio", "select"]),
    options: Schema.Array(Schema.String.check(Schema.isMaxLength(MAX_PDF_FORM_TEXT_LENGTH))),
  }),
])

export type PdfFormField = typeof PdfFormFieldSchema.Type

export const PdfFormInspectionSchema = Schema.Struct({
  fields: Schema.Array(PdfFormFieldSchema).check(Schema.isMaxLength(MAX_PDF_FORM_FIELDS)),
  unsupportedFields: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  pageCount: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_PAGES })),
})

export type PdfFormInspection = typeof PdfFormInspectionSchema.Type

export const PdfFormValuesSchema = Schema.Record(
  Schema.String.check(Schema.isMaxLength(MAX_PDF_FORM_FIELD_NAME_LENGTH)),
  Schema.String.check(Schema.isMaxLength(MAX_PDF_FORM_TEXT_LENGTH)),
).check(Schema.isMaxProperties(MAX_PDF_FORM_FIELDS))

export type PdfFormValues = typeof PdfFormValuesSchema.Type

export const PdfOcrFormSchema = Schema.Struct({
  recognizeScannedPages: Schema.Boolean,
  preferAccuracy: Schema.Boolean,
})

export type PdfOcrFormValues = typeof PdfOcrFormSchema.Type

export const PdfToMarkdownFormSchema = PdfOcrFormSchema

export type PdfToMarkdownFormValues = PdfOcrFormValues

export const PdfOcrQualitySchema = Schema.Literals(["speed", "accuracy"])

export type PdfOcrQuality = typeof PdfOcrQualitySchema.Type

export const PdfOcrProgressSchema = Schema.Struct({
  phase: Schema.Literals(["scanning", "rendering", "loading-model", "recognizing"]),
  pageNumber: Schema.Int.check(Schema.isGreaterThan(0)),
  pageEndNumber: Schema.optional(Schema.Int.check(Schema.isGreaterThan(0))),
  pageCount: Schema.Int.check(Schema.isGreaterThan(0)),
})

export type PdfOcrProgress = typeof PdfOcrProgressSchema.Type

export const PdfOcrLineSchema = Schema.Struct({
  text: Schema.String,
  x: Schema.Finite,
  y: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite,
  score: Schema.Finite,
})

export type PdfOcrLine = typeof PdfOcrLineSchema.Type

export const PdfOcrPagesSchema = Schema.Array(Schema.Array(PdfOcrLineSchema))

const PdfPasswordSchema = Schema.String.check(
  Schema.isMinLength(MIN_PDF_PASSWORD_LENGTH),
  Schema.isMaxLength(MAX_PDF_PASSWORD_LENGTH),
)

export const PdfProtectFormSchema = Schema.Struct({
  password: PdfPasswordSchema,
  confirmation: Schema.String,
})

export type PdfProtectFormValues = typeof PdfProtectFormSchema.Type

export const PdfUnlockFormSchema = Schema.Struct({
  password: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(MAX_PDF_PASSWORD_LENGTH)),
})

export type PdfUnlockFormValues = typeof PdfUnlockFormSchema.Type

export const PdfPageRangeSchema = Schema.Struct({
  start: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_PAGES })),
  end: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_PAGES })),
})

export type PdfPageRange = typeof PdfPageRangeSchema.Type

export const PdfSplitModeSchema = Schema.Literals(["every", "chunks", "ranges"])

export type PdfSplitMode = typeof PdfSplitModeSchema.Type

export const PdfSplitRangeSchema = Schema.Struct({
  id: Schema.String,
  start: Schema.String,
  end: Schema.String,
})

export type PdfSplitRange = typeof PdfSplitRangeSchema.Type

export const PdfSplitFormSchema = Schema.Struct({
  mode: PdfSplitModeSchema,
  pagesPerFile: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: MAX_PDF_PAGES })),
  ranges: Schema.Array(PdfSplitRangeSchema),
})

export type PdfSplitFormValues = typeof PdfSplitFormSchema.Type

export const PdfExtractFormSchema = Schema.Struct({
  selection: Schema.String.check(Schema.isMaxLength(10_000)),
})

export type PdfExtractFormValues = typeof PdfExtractFormSchema.Type

export const PdfAnnotateModeSchema = Schema.Literals(["numbers", "watermark"])
export type PdfAnnotateMode = typeof PdfAnnotateModeSchema.Type

export const PdfNumberPositionSchema = Schema.Literals([
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "middle-center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
])
export type PdfNumberPosition = typeof PdfNumberPositionSchema.Type

export const PdfNumberFormatSchema = Schema.Literals(["number", "page-number", "number-total"])
export type PdfNumberFormat = typeof PdfNumberFormatSchema.Type

export const PdfWatermarkKindSchema = Schema.Literals(["text", "image"])
export type PdfWatermarkKind = typeof PdfWatermarkKindSchema.Type

export const PdfWatermarkPlacementSchema = Schema.Literals(["single", "tiled"])
export type PdfWatermarkPlacement = typeof PdfWatermarkPlacementSchema.Type

export const PdfAnnotateFormSchema = Schema.Struct({
  mode: PdfAnnotateModeSchema,
  pageSelection: Schema.String.check(Schema.isMaxLength(10_000)),
  numberStart: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 9_999 })),
  skipFirstPage: Schema.Boolean,
  numberFormat: PdfNumberFormatSchema,
  numberPosition: PdfNumberPositionSchema,
  numberFontSize: Schema.Int.check(Schema.isBetween({ minimum: 8, maximum: 72 })),
  numberMargin: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 144 })),
  watermarkKind: PdfWatermarkKindSchema,
  watermarkText: Schema.String.check(Schema.isMaxLength(200)),
  watermarkPlacement: PdfWatermarkPlacementSchema,
  watermarkOpacity: Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 100 })),
  watermarkRotation: Schema.Int.check(Schema.isBetween({ minimum: -180, maximum: 180 })),
  watermarkFontSize: Schema.Int.check(Schema.isBetween({ minimum: 12, maximum: 200 })),
  watermarkScale: Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 100 })),
})

export type PdfAnnotateFormValues = typeof PdfAnnotateFormSchema.Type

export const PdfImageDpiSchema = Schema.Literals([72, 150, 300])

export type PdfImageDpi = typeof PdfImageDpiSchema.Type

export const PdfImageFormSchema = Schema.Struct({
  format: ImageFormatSchema,
  quality: QualitySchema,
  dpi: PdfImageDpiSchema,
  pageSelection: Schema.String.check(Schema.isMaxLength(10_000)),
})

export type PdfImageFormValues = typeof PdfImageFormSchema.Type

export const ImagePdfModeSchema = Schema.Literals(["one", "separate"])

export type ImagePdfMode = typeof ImagePdfModeSchema.Type

export const ImagePdfPageSizeSchema = Schema.Literals(["fit", "a4"])

export type ImagePdfPageSize = typeof ImagePdfPageSizeSchema.Type

export const ImagePdfFormSchema = Schema.Struct({
  mode: ImagePdfModeSchema,
  pageSize: ImagePdfPageSizeSchema,
  quality: QualitySchema,
})

export type ImagePdfFormValues = typeof ImagePdfFormSchema.Type
