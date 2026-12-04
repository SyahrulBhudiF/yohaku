import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  type PDFField,
  PDFRadioGroup,
  PDFTextField,
} from "pdf-lib"

import { PdfFormFillError } from "@/infrastructure/errors/pdf"
import {
  MAX_PDF_FORM_FIELDS,
  MAX_PDF_PAGES,
  type PdfFormField,
  type PdfFormInspection,
  type PdfFormValues,
} from "@/libs/schemas/pdf"

const readDocument = async (bytes: ArrayBuffer) => {
  const document = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  })

  if (document.isEncrypted) {
    throw new PdfFormFillError({ message: "This PDF is password-protected. Unlock it first." })
  }

  const pageCount = document.getPageCount()

  if (pageCount > MAX_PDF_PAGES) {
    throw new PdfFormFillError({
      message: `PDFs can have at most ${MAX_PDF_PAGES.toLocaleString()} pages.`,
    })
  }

  const form = document.getForm()

  if (form.hasXFA()) {
    throw new PdfFormFillError({
      message:
        "This PDF uses an XFA form, which is not supported. Save it as a standard PDF form first.",
    })
  }

  return { document, form, pageCount }
}

const inspectField = (field: PDFField): PdfFormField | null => {
  const name = field.getName()
  const base = {
    name,
    label: name.split(".").at(-1) ?? name,
    required: field.isRequired(),
    readOnly: field.isReadOnly(),
  }

  if (field instanceof PDFTextField && !field.isRichFormatted()) {
    return {
      ...base,
      kind: "text",
      value: field.getText() ?? "",
      multiline: field.isMultiline(),
      maxLength: field.getMaxLength(),
    }
  }

  if (field instanceof PDFCheckBox) {
    return { ...base, kind: "checkbox", value: String(field.isChecked()) }
  }

  if (field instanceof PDFRadioGroup) {
    return {
      ...base,
      kind: "radio",
      value: field.getSelected() ?? "",
      options: field.getOptions(),
    }
  }

  if (field instanceof PDFDropdown && !field.isMultiselect()) {
    return {
      ...base,
      kind: "select",
      value: field.getSelected()[0] ?? "",
      options: field.getOptions(),
    }
  }

  return null
}

export const inspectPdfFormBytes = async (bytes: ArrayBuffer): Promise<PdfFormInspection> => {
  const { form, pageCount } = await readDocument(bytes)
  const sourceFields = form.getFields()

  if (sourceFields.length > MAX_PDF_FORM_FIELDS) {
    throw new PdfFormFillError({
      message: `This PDF has more than ${MAX_PDF_FORM_FIELDS} form fields.`,
    })
  }

  const fields = sourceFields.flatMap((field) => {
    const inspected = inspectField(field)

    return inspected ? [inspected] : []
  })

  if (fields.length === 0) {
    throw new PdfFormFillError({
      message:
        "No supported fillable fields were found. Scanned PDFs and XFA forms are not supported.",
    })
  }

  return { fields, unsupportedFields: sourceFields.length - fields.length, pageCount }
}

export const fillPdfFormBytes = async (
  bytes: ArrayBuffer,
  values: PdfFormValues,
): Promise<ArrayBuffer> => {
  const { document, form } = await readDocument(bytes)
  const sourceFields = form.getFields()

  if (sourceFields.length > MAX_PDF_FORM_FIELDS) {
    throw new PdfFormFillError({
      message: `This PDF has more than ${MAX_PDF_FORM_FIELDS} form fields.`,
    })
  }

  const supported = sourceFields.flatMap((field) => {
    const inspected = inspectField(field)

    return inspected ? [{ field, inspected }] : []
  })
  const names = new Set(supported.map(({ inspected }) => inspected.name))

  if (Object.keys(values).some((name) => !names.has(name))) {
    throw new PdfFormFillError({ message: "The form values do not match this PDF." })
  }

  for (const { field, inspected } of supported) {
    if (inspected.readOnly || !Object.hasOwn(values, inspected.name)) continue

    const value = values[inspected.name]!

    if (
      inspected.required &&
      (value.trim() === "" || (inspected.kind === "checkbox" && value !== "true"))
    ) {
      throw new PdfFormFillError({ message: `Complete the required field “${inspected.label}”.` })
    }

    if (inspected.kind === "text") {
      if (inspected.maxLength !== undefined && value.length > inspected.maxLength) {
        throw new PdfFormFillError({
          message: `“${inspected.label}” allows at most ${inspected.maxLength} characters.`,
        })
      }

      if (field instanceof PDFTextField) field.setText(value || undefined)
    } else if (inspected.kind === "checkbox") {
      if (value !== "true" && value !== "false") {
        throw new PdfFormFillError({ message: `Invalid value for “${inspected.label}”.` })
      }

      if (field instanceof PDFCheckBox) {
        if (value === "true") field.check()
        else field.uncheck()
      }
    } else {
      if (value !== "" && !inspected.options.includes(value)) {
        throw new PdfFormFillError({
          message: `Choose an available option for “${inspected.label}”.`,
        })
      }

      if (field instanceof PDFRadioGroup) {
        if (value) field.select(value)
        else field.clear()
      } else if (field instanceof PDFDropdown) {
        if (value) field.select(value)
        else field.clear()
      }
    }
  }

  form.updateFieldAppearances()

  const output = await document.save()

  return output.slice().buffer as ArrayBuffer
}
