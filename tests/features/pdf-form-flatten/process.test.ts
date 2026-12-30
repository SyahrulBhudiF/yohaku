import { unzipSync } from "fflate"
import { PDFDict, PDFDocument, PDFName, StandardFonts } from "pdf-lib"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  processPdfFormFlatten,
  processPdfFormFlattenBatch,
} from "@/features/pdf-form-flatten/process"
import { MAX_PDF_BYTES, MAX_PDF_FORM_FIELDS } from "@/libs/schemas/pdf"
import { loadInlineWorker } from "../../support/inline-worker"

const pdfFile = (bytes: Uint8Array, name: string) => {
  const buffer = new ArrayBuffer(bytes.byteLength)

  new Uint8Array(buffer).set(bytes)

  return new File([buffer], name, { type: "application/pdf" })
}

const InlineWorker = await loadInlineWorker(() => import("@/features/pdf-form-flatten/worker"))

const makeForm = async () => {
  const document = await PDFDocument.create()
  const page = document.addPage([300, 400])
  const form = document.getForm()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const name = form.createTextField("Applicant.Name")

  name.setText("Ada Lovelace")
  name.addToPage(page, { x: 24, y: 350, width: 220, height: 24 })

  const consent = form.createCheckBox("Applicant.Consent")

  consent.check()
  consent.addToPage(page, { x: 24, y: 310, width: 18, height: 18 })

  const plan = form.createRadioGroup("Applicant.Plan")

  plan.addOptionToPage("Basic", page, { x: 24, y: 270, width: 18, height: 18 })
  plan.addOptionToPage("Plus", page, { x: 24, y: 245, width: 18, height: 18 })
  plan.select("Plus")

  const country = form.createDropdown("Applicant.Country")

  country.addOptions(["Japan", "Indonesia"])
  country.select("Japan")
  country.addToPage(page, { x: 24, y: 205, width: 180, height: 24 })
  form.updateFieldAppearances(font)

  const note = document.context.obj({ Type: "Annot", Subtype: "Text", Rect: [10, 10, 30, 30] })

  page.node.addAnnot(document.context.register(note))

  return pdfFile(await document.save(), "application.pdf")
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("PDF form flatten process", () => {
  it("keeps field appearances visible and removes all editable fields in a worker", async () => {
    vi.stubGlobal("Worker", InlineWorker)

    const file = await makeForm()
    const result = await processPdfFormFlatten(file)
    const flattened = await PDFDocument.load(await result.blob.arrayBuffer())

    expect(result).toMatchObject({
      fileName: "application-flattened.pdf",
      inputBytes: file.size,
      outputBytes: result.blob.size,
      fieldCount: 4,
      pageCount: 1,
    })
    expect(flattened.getPageCount()).toBe(1)
    expect(flattened.getForm().getFields()).toHaveLength(0)

    const annotations = flattened.getPage(0).node.Annots()

    expect(annotations?.size()).toBe(1)
    expect(annotations?.lookup(0, PDFDict).get(PDFName.of("Subtype"))).toBe(PDFName.of("Text"))

    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs")
    const task = getDocument({
      data: new Uint8Array(await result.blob.arrayBuffer()),
      useWorkerFetch: false,
    })

    try {
      const pdf = await task.promise
      const page = await pdf.getPage(1)
      const { items } = await page.getTextContent()

      expect(items.map((item) => ("str" in item ? item.str : "")).join(" ")).toContain(
        "Ada Lovelace",
      )
    } finally {
      await task.destroy()
    }
  })

  it("keeps valid flattened PDFs in the ZIP when another input fails", async () => {
    vi.stubGlobal("Worker", InlineWorker)

    const form = await makeForm()
    const result = await processPdfFormFlattenBatch([
      form,
      new File(["broken"], "broken.pdf", { type: "application/pdf" }),
      new File([form], "second.pdf", { type: "application/pdf" }),
    ])
    const entries = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

    expect(result.completed).toBe(2)
    expect(result.failures).toMatchObject([{ index: 1, name: "broken.pdf" }])
    expect(Object.keys(entries)).toEqual(["application-flattened.pdf", "second-flattened.pdf"])

    for (const bytes of Object.values(entries)) {
      const output = await PDFDocument.load(bytes)

      expect(output.getForm().getFields()).toHaveLength(0)
      expect(output.getPageCount()).toBe(1)
    }
  })

  it("rejects fieldless and corrupt PDFs with a typed failure", async () => {
    const document = await PDFDocument.create()

    document.addPage()

    await expect(
      processPdfFormFlatten(pdfFile(await document.save(), "plain.pdf")),
    ).rejects.toMatchObject({
      _tag: "PdfFormFlattenError",
      message: "No interactive form fields were found in this PDF.",
    })
    await expect(
      processPdfFormFlatten(new File(["broken"], "broken.pdf", { type: "application/pdf" })),
    ).rejects.toMatchObject({ _tag: "PdfFormFlattenError" })
  })

  it("rejects field counts and file sizes above their shared limits", async () => {
    const document = await PDFDocument.create()
    const page = document.addPage()
    const form = document.getForm()

    for (let index = 0; index <= MAX_PDF_FORM_FIELDS; index += 1) {
      form.createCheckBox(`Field.${index}`).addToPage(page, { x: 10, y: 10, width: 10, height: 10 })
    }

    await expect(
      processPdfFormFlatten(pdfFile(await document.save(), "many-fields.pdf")),
    ).rejects.toMatchObject({
      _tag: "PdfFormFlattenError",
      message: `This PDF has more than ${MAX_PDF_FORM_FIELDS} form fields.`,
    })

    await expect(
      processPdfFormFlatten(
        new File([new ArrayBuffer(MAX_PDF_BYTES + 1)], "large.pdf", { type: "application/pdf" }),
      ),
    ).rejects.toMatchObject({
      _tag: "PdfFormFlattenError",
      message: `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
    })
  }, 30_000)
})
