import { describe, expect, it } from "vitest"

import type { PdfFormField } from "@/libs/schemas/pdf"
import {
  createPdfFormDefaults,
  mapFormValuesToPdfFields,
} from "@/features/pdf-form-fill/form-values"

const fields: ReadonlyArray<PdfFormField> = [
  {
    name: "Applicant.Name",
    label: "Name",
    value: "",
    required: true,
    readOnly: false,
    kind: "text",
    multiline: false,
  },
  {
    name: "Applicant.Consent",
    label: "Consent",
    value: "false",
    required: false,
    readOnly: false,
    kind: "checkbox",
  },
]

describe("PDF form value mapping", () => {
  it("keeps PDF field names with dots out of TanStack Form's nested paths", () => {
    expect(createPdfFormDefaults(fields)).toEqual({ "field-0": "", "field-1": "false" })
  })

  it("maps edited form state back to the exact PDF field names", () => {
    expect(
      mapFormValuesToPdfFields(fields, { "field-0": "Ada Lovelace", "field-1": "true" }),
    ).toEqual({
      "Applicant.Name": "Ada Lovelace",
      "Applicant.Consent": "true",
    })
  })
})
