import { PDFDocument } from "pdf-lib"
import { afterEach, describe, expect, it, vi } from "vitest"

import { inspectPdfForm, processPdfFormFill } from "@/features/pdf-form-fill/process"
import { MAX_PDF_BYTES, type PdfFormValues } from "@/libs/schemas/pdf"
import { loadInlineWorker } from "../../support/inline-worker"

const makeForm = async () => {
  const document = await PDFDocument.create()
  const page = document.addPage([300, 400])
  const form = document.getForm()
  const name = form.createTextField("Applicant.Name")

  name.setMaxLength(40)
  name.enableRequired()
  name.addToPage(page, { x: 24, y: 350, width: 220, height: 24 })

  const consent = form.createCheckBox("Applicant.Consent")

  consent.addToPage(page, { x: 24, y: 310, width: 18, height: 18 })

  const plan = form.createRadioGroup("Applicant.Plan")

  plan.addOptionToPage("Basic", page, { x: 24, y: 270, width: 18, height: 18 })
  plan.addOptionToPage("Plus", page, { x: 24, y: 245, width: 18, height: 18 })

  const country = form.createDropdown("Applicant.Country")

  country.addOptions(["Japan", "Indonesia"])
  country.addToPage(page, { x: 24, y: 205, width: 180, height: 24 })

  const bytes = await document.save()

  const pdfBytes = new ArrayBuffer(bytes.byteLength)

  new Uint8Array(pdfBytes).set(bytes)

  return new File([pdfBytes], "application.pdf", { type: "application/pdf" })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("PDF form fill process", () => {
  it("inspects and fills text, checkbox, radio, and dropdown fields in a worker", async () => {
    const InlineWorker = await loadInlineWorker(() => import("@/features/pdf-form-fill/worker"))

    vi.stubGlobal("Worker", InlineWorker)

    const file = await makeForm()
    const inspection = await inspectPdfForm(file)

    expect(inspection).toMatchObject({
      pageCount: 1,
      unsupportedFields: 0,
      fields: [
        { name: "Applicant.Name", kind: "text", required: true, maxLength: 40 },
        { name: "Applicant.Consent", kind: "checkbox", value: "false" },
        { name: "Applicant.Plan", kind: "radio", options: ["Basic", "Plus"] },
        { name: "Applicant.Country", kind: "select", options: ["Japan", "Indonesia"] },
      ],
    })

    const values: PdfFormValues = {
      "Applicant.Name": "Ada Lovelace",
      "Applicant.Consent": "true",
      "Applicant.Plan": "Plus",
      "Applicant.Country": "Indonesia",
    }
    const result = await processPdfFormFill(file, values)
    const filled = await PDFDocument.load(await result.blob.arrayBuffer())
    const filledForm = filled.getForm()

    expect(result).toMatchObject({
      fileName: "application-filled.pdf",
      inputBytes: file.size,
      outputBytes: result.blob.size,
    })
    expect(filledForm.getTextField("Applicant.Name").getText()).toBe("Ada Lovelace")
    expect(filledForm.getCheckBox("Applicant.Consent").isChecked()).toBe(true)
    expect(filledForm.getRadioGroup("Applicant.Plan").getSelected()).toBe("Plus")
    expect(filledForm.getDropdown("Applicant.Country").getSelected()).toEqual(["Indonesia"])
  })

  it("rejects missing required values, invalid choices, corrupt and non-fillable PDFs", async () => {
    const file = await makeForm()
    const base: PdfFormValues = {
      "Applicant.Name": "",
      "Applicant.Consent": "false",
      "Applicant.Plan": "",
      "Applicant.Country": "",
    }

    await expect(processPdfFormFill(file, base)).rejects.toMatchObject({
      _tag: "PdfFormFillError",
      message: "Complete the required field “Name”.",
    })
    await expect(
      processPdfFormFill(file, { ...base, "Applicant.Name": "Ada", "Applicant.Plan": "Unknown" }),
    ).rejects.toMatchObject({
      _tag: "PdfFormFillError",
      message: "Choose an available option for “Plan”.",
    })
    await expect(
      inspectPdfForm(new File(["not a PDF"], "broken.pdf", { type: "application/pdf" })),
    ).rejects.toMatchObject({ _tag: "PdfFormFillError" })

    const emptyForm = await PDFDocument.create()

    emptyForm.addPage()
    const nonFillableBytes = await emptyForm.save()
    const nonFillableBuffer = new ArrayBuffer(nonFillableBytes.byteLength)

    new Uint8Array(nonFillableBuffer).set(nonFillableBytes)
    const nonFillable = new File([nonFillableBuffer], "plain.pdf", { type: "application/pdf" })

    await expect(inspectPdfForm(nonFillable)).rejects.toMatchObject({
      _tag: "PdfFormFillError",
      message:
        "No supported fillable fields were found. Scanned PDFs and XFA forms are not supported.",
    })
  })

  it("enforces the PDF input byte cap before parsing", async () => {
    const oversized = new File([new Uint8Array(MAX_PDF_BYTES + 1)], "large.pdf", {
      type: "application/pdf",
    })

    await expect(inspectPdfForm(oversized)).rejects.toMatchObject({
      _tag: "PdfFormFillError",
      message: `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
    })
  })
})
