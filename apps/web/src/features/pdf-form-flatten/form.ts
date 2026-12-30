import { PDFDocument } from "pdf-lib"

import { PdfFormFlattenError } from "@/infrastructure/errors/pdf"
import { MAX_PDF_FORM_FIELDS, MAX_PDF_PAGES } from "@/libs/schemas/pdf"

export interface PdfFormFlattenBytes {
  readonly bytes: ArrayBuffer
  readonly fieldCount: number
  readonly pageCount: number
}

export const flattenPdfFormBytes = async (bytes: ArrayBuffer): Promise<PdfFormFlattenBytes> => {
  const document = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  })

  if (document.isEncrypted) {
    throw new PdfFormFlattenError({ message: "This PDF is password-protected. Unlock it first." })
  }

  const pageCount = document.getPageCount()

  if (pageCount === 0 || pageCount > MAX_PDF_PAGES) {
    throw new PdfFormFlattenError({
      message: `PDFs must have between 1 and ${MAX_PDF_PAGES.toLocaleString()} pages.`,
    })
  }

  const form = document.getForm()

  if (form.hasXFA()) {
    throw new PdfFormFlattenError({
      message:
        "This PDF uses an XFA form, which is not supported. Save it as a standard PDF form first.",
    })
  }

  const fieldCount = form.getFields().length

  if (fieldCount === 0) {
    throw new PdfFormFlattenError({ message: "No interactive form fields were found in this PDF." })
  }

  if (fieldCount > MAX_PDF_FORM_FIELDS) {
    throw new PdfFormFlattenError({
      message: `This PDF has more than ${MAX_PDF_FORM_FIELDS} form fields.`,
    })
  }

  form.flatten()

  // pdf-lib deletes child widgets but can leave their references on the page.
  for (const page of document.getPages()) {
    const annotations = page.node.Annots()

    if (!annotations) continue

    for (let index = annotations.size() - 1; index >= 0; index--) {
      if (annotations.lookup(index) === undefined) annotations.remove(index)
    }
  }

  const output = await document.save()

  return {
    bytes: output.slice().buffer as ArrayBuffer,
    fieldCount,
    pageCount,
  }
}
