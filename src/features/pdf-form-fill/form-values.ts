import type { PdfFormField, PdfFormValues } from "@/libs/schemas/pdf"

const formFieldKey = (index: number) => `field-${index}`

export const createPdfFormDefaults = (fields: ReadonlyArray<PdfFormField>): PdfFormValues =>
  Object.fromEntries(
    fields.map((field, index) => [formFieldKey(index), field.value]),
  ) as PdfFormValues

export const mapFormValuesToPdfFields = (
  fields: ReadonlyArray<PdfFormField>,
  values: PdfFormValues,
): PdfFormValues =>
  Object.fromEntries(
    fields.map((field, index) => [field.name, values[formFieldKey(index)] ?? field.value]),
  ) as PdfFormValues
