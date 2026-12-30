import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, test } from "vitest"

import { processPdfAnnotate } from "@/features/pdf-annotate/process"
import { processPdfFormFill } from "@/features/pdf-form-fill/process"
import { processPdfFormFlatten } from "@/features/pdf-form-flatten/process"
import { signPdf } from "@/features/pdf-sign/process"
import { extractPdfPages, mergePdfPages, splitPdf } from "@/features/pdf-tools/process"
import type { PdfFileEntry, PdfPageEntry } from "@/features/pdf-tools/store"
import type { PdfAnnotateFormValues, PdfFormValues } from "@/libs/schemas/pdf"

const result = (name: string) => ({ writeResult: `.amp/in/bench-pdftool-${name}.json` })
const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

const signaturePng = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=",
    "base64",
  ),
)

const makeTextPdf = async (pageCount: number, label: string) => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    const page = document.addPage()

    page.drawText(`${label} page ${pageNumber}`, { font, x: 48, y: 740, size: 12 })
  }

  return new Uint8Array(await document.save())
}

const pdfEntry = (id: string, file: File, pageCount: number): PdfFileEntry => ({
  id,
  file,
  name: file.name,
  size: file.size,
  pageCount,
})

const makeForm = async (fieldCount: number) => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const form = document.getForm()
  const fieldsPerPage = 10
  const pages: Array<ReturnType<typeof document.addPage>> = []

  for (let pageIndex = 0; pageIndex < Math.ceil(fieldCount / fieldsPerPage); pageIndex++) {
    pages.push(document.addPage([400, 600]))
  }

  for (let index = 0; index < fieldCount; index++) {
    const page = pages[Math.floor(index / fieldsPerPage)]!
    const row = index % fieldsPerPage
    const field = form.createTextField(`field.${index + 1}`)

    field.setText(`Value ${index + 1}`)
    field.addToPage(page, { x: 24, y: 540 - row * 48, width: 320, height: 24 })
  }

  form.updateFieldAppearances(font)

  return new Uint8Array(await document.save())
}

const numberValues: PdfAnnotateFormValues = {
  mode: "numbers",
  pageSelection: "",
  numberStart: 1,
  skipFirstPage: false,
  numberFormat: "number-total",
  numberPosition: "bottom-center",
  numberFontSize: 12,
  numberMargin: 24,
  watermarkKind: "text",
  watermarkText: "DRAFT",
  watermarkPlacement: "single",
  watermarkOpacity: 20,
  watermarkRotation: -45,
  watermarkFontSize: 48,
  watermarkScale: 35,
}

const watermarkValues: PdfAnnotateFormValues = {
  ...numberValues,
  mode: "watermark",
  watermarkText: "CONFIDENTIAL",
  watermarkPlacement: "tiled",
  watermarkRotation: -30,
  watermarkFontSize: 40,
  watermarkOpacity: 15,
}

let firstPdf: File
let secondPdf: File
let firstEntry: PdfFileEntry
let secondEntry: PdfFileEntry
let mergePages: ReadonlyArray<PdfPageEntry>
let formFile: File
let formValues: PdfFormValues
let signaturePlacements: ReadonlyArray<Parameters<typeof signPdf>[1][number]>

beforeAll(async () => {
  const pageCount = 50
  const firstBytes = await makeTextPdf(pageCount, "First")
  const secondBytes = await makeTextPdf(25, "Second")

  firstPdf = new File([firstBytes], "first.pdf", { type: "application/pdf" })
  secondPdf = new File([secondBytes], "second.pdf", { type: "application/pdf" })
  firstEntry = pdfEntry("first", firstPdf, pageCount)
  secondEntry = pdfEntry("second", secondPdf, 25)
  mergePages = [
    ...Array.from({ length: pageCount }, (_, index) => ({
      id: `first:${index + 1}`,
      fileId: "first",
      pageNumber: index + 1,
    })),
    ...Array.from({ length: 25 }, (_, index) => ({
      id: `second:${index + 1}`,
      fileId: "second",
      pageNumber: index + 1,
    })),
  ]

  const formBytes = await makeForm(50)

  formFile = new File([formBytes], "application.pdf", { type: "application/pdf" })
  formValues = Object.fromEntries(
    Array.from({ length: 50 }, (_, index) => [`field.${index + 1}`, `Updated ${index + 1}`]),
  )
  signaturePlacements = Array.from({ length: 5 }, (_, index) => ({
    page: index * 10 + 1,
    png: signaturePng,
    x: 0.1,
    y: 0.1,
    width: 0.2,
    height: 0.08,
  }))
}, 60_000)

test("merges, splits, and extracts PDF pages", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("merge 75 pages from two PDFs", result("merge"), () =>
      mergePdfPages({ files: [firstEntry, secondEntry], pages: mergePages }),
    ),
    bench("split 50 pages into 10 chunks", result("split-chunks"), () =>
      splitPdf({ file: firstEntry, mode: "chunks", pagesPerFile: 5, ranges: [] }),
    ),
    bench("split 50 pages into single pages", result("split-every"), () =>
      splitPdf({ file: firstEntry, mode: "every", pagesPerFile: 1, ranges: [] }),
    ),
    bench("extract 10 of 50 pages", result("extract"), () =>
      extractPdfPages({
        file: firstEntry,
        pages: Array.from({ length: 10 }, (_, index) => index * 5 + 1),
      }),
    ),
    runOptions,
  )
})

test("numbers and watermarks PDF pages", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("page numbers · 50 pages", result("annotate-numbers"), () =>
      processPdfAnnotate({
        file: firstPdf,
        pageCount: 50,
        values: numberValues,
        logo: null,
      }),
    ),
    bench("tiled watermark · 50 pages", result("annotate-watermark"), () =>
      processPdfAnnotate({
        file: firstPdf,
        pageCount: 50,
        values: watermarkValues,
        logo: null,
      }),
    ),
    runOptions,
  )
})

test("fills and flattens a PDF form", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("fill form · 50 fields", result("form-fill"), () =>
      processPdfFormFill(formFile, formValues),
    ),
    bench("flatten form · 50 fields", result("form-flatten"), () =>
      processPdfFormFlatten(formFile),
    ),
    runOptions,
  )
})

test("signs PDF pages", { timeout: 120_000 }, async ({ bench }) => {
  await bench("sign 5 pages of a 50-page PDF", result("sign"), () =>
    signPdf(firstPdf, signaturePlacements),
  ).run(runOptions)
})
