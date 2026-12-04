import { ok } from "node:assert/strict"
import { PDFDict, PDFDocument, PDFName, degrees } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { annotatePdf } from "@/features/pdf-annotate/annotate"
import { processPdfAnnotate } from "@/features/pdf-annotate/process"
import type { PdfAnnotateOptions } from "@/features/pdf-annotate/types"
import type { PdfAnnotateFormValues } from "@/libs/schemas/pdf"
import { extractPdfText, fixtureBytes, fixtureFile } from "../../support/pdf"

const blankPdf = async (pages: number) => {
  const document = await PDFDocument.create()

  for (let index = 0; index < pages; index += 1) {
    document.addPage([400, 500])
  }

  return new Uint8Array(await document.save())
}

const baseOptions = (overrides: Partial<PdfAnnotateOptions>): PdfAnnotateOptions => ({
  mode: "numbers",
  pages: [1, 2],
  number: {
    start: 1,
    format: "number",
    position: "bottom-center",
    fontSize: 12,
    margin: 24,
  },
  watermark: {
    kind: "text",
    text: "DRAFT",
    placement: "single",
    opacity: 20,
    rotation: -45,
    fontSize: 48,
    scale: 35,
  },
  ...overrides,
})

describe("pdf annotation core", () => {
  it("numbers the selected pages and uses the document total", async () => {
    const source = await blankPdf(2)
    const output = await annotatePdf(
      source.buffer,
      baseOptions({ number: { ...baseOptions({}).number, format: "number-total" } }),
    )
    const pages = await extractPdfText(output)

    expect(pages).toHaveLength(2)
    expect(pages[0]).toContain("1 / 2")
    expect(pages[1]).toContain("2 / 2")
  })

  it("keeps the number upright in the same display corner for every page rotation", async () => {
    const { getDocument, Util } = await import("pdfjs-dist/legacy/build/pdf.mjs")
    const source = await PDFDocument.create()
    const rotations = [0, 90, 180, 270]

    for (const rotation of rotations) {
      const page = source.addPage([400, 500])

      page.setRotation(degrees(rotation))
    }

    const bytes = await source.save()
    const output = await annotatePdf(
      bytes.slice().buffer,
      baseOptions({
        pages: [1, 2, 3, 4],
        number: { ...baseOptions({}).number, position: "bottom-left" },
      }),
    )
    const task = getDocument({ data: output, useWorkerFetch: false })

    try {
      const annotated = await task.promise

      for (const [index, rotation] of rotations.entries()) {
        const page = await annotated.getPage(index + 1)
        const viewport = page.getViewport({ scale: 1 })
        const { items } = await page.getTextContent()
        const number = items.find((item) => "str" in item && item.str === String(index + 1))

        expect(page.rotate).toBe(rotation)
        ok(number && "transform" in number, `Missing page number ${index + 1}`)

        const matrix = Util.transform(viewport.transform, number.transform)
        const expectedY = rotation === 0 || rotation === 180 ? 476 : 376

        expect(matrix.map((value) => value + 0)).toEqual([12, 0, 0, -12, 24, expectedY])
      }
    } finally {
      await task.destroy()
    }
  })

  it("adds a text watermark only to the selected page", async () => {
    const source = await blankPdf(2)
    const output = await annotatePdf(
      source.buffer,
      baseOptions({
        mode: "watermark",
        pages: [2],
        watermark: {
          kind: "text",
          text: "CONFIDENTIAL",
          placement: "single",
          opacity: 25,
          rotation: -45,
          fontSize: 32,
          scale: 35,
        },
      }),
    )
    const pages = await extractPdfText(output)

    expect(pages[0]).not.toContain("CONFIDENTIAL")
    expect(pages[1]).toContain("CONFIDENTIAL")
  })
})

const logoOptions: PdfAnnotateFormValues = {
  mode: "watermark",
  pageSelection: "2",
  numberStart: 1,
  skipFirstPage: false,
  numberFormat: "number",
  numberPosition: "bottom-center",
  numberFontSize: 12,
  numberMargin: 24,
  watermarkKind: "image",
  watermarkText: "DRAFT",
  watermarkPlacement: "single",
  watermarkOpacity: 20,
  watermarkRotation: -45,
  watermarkFontSize: 32,
  watermarkScale: 35,
}

it("embeds a PNG watermark only on the selected page in the downloaded PDF", async () => {
  const file = new File([await blankPdf(2)], "report.pdf", { type: "application/pdf" })
  const logo = new File([await fixtureBytes("palette.png")], "logo.png", { type: "image/png" })
  const output = await processPdfAnnotate({ file, pageCount: 2, values: logoOptions, logo })
  const annotated = await PDFDocument.load(await output.blob.arrayBuffer())
  const imagesPerPage = annotated.getPages().map((page) => {
    const objects = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict)

    return objects?.keys().length ?? 0
  })

  expect(output).toMatchObject({ fileName: "report-watermarked.pdf", pages: 1 })
  expect(imagesPerPage).toEqual([0, 1])
})

it("rejects missing watermark logos and locked PDFs at the annotation boundary", async () => {
  const values = { ...logoOptions, pageSelection: "1" }
  const file = await fixtureFile("enc.pdf")

  await expect(
    processPdfAnnotate({ file, pageCount: 1, values, logo: null }),
  ).rejects.toMatchObject({
    _tag: "PdfAnnotateError",
    message: "Choose a PNG or JPEG watermark image.",
  })
  await expect(
    processPdfAnnotate({ file, pageCount: 1, values: { ...values, mode: "numbers" }, logo: null }),
  ).rejects.toMatchObject({ _tag: "PdfAnnotateError", message: expect.stringMatching(/Unlock it/) })
})
