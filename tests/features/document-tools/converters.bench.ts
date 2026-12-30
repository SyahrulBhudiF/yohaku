import { readFileSync } from "node:fs"

import { PDFDocument, StandardFonts } from "pdf-lib"
import { afterAll, beforeAll, test, vi } from "vitest"

import { convertCsvExcel } from "@/features/csv-excel/process"
import { processExcelToPdf } from "@/features/document-tools/process"
import { convertJsonCsv } from "@/features/json-csv/process"
import { convertMarkdownToPdf } from "@/features/markdown-to-pdf/process"
import { convertMarkdownToWord } from "@/features/markdown-to-word/process"
import { convertPdfToExcel } from "@/features/pdf-to-excel/process"
import { convertPdfToMarkdown } from "@/features/pdf-to-markdown/process"
import { convertPdfToWord } from "@/features/pdf-to-word/process"
import { processPowerPointToPdf } from "@/features/powerpoint-to-pdf/process"
import { convertWordToMarkdown } from "@/features/word-to-markdown/process"
import { convertWordToPdf } from "@/features/word-to-pdf/process"
import { convertCsvToXlsx } from "@/libs/utils/tabular-wasm"
import { initSync as initWordPdfSync } from "@/libs/wasm/word-pdf-core/word_pdf_core.js"
import { initSync as initPptxPdfSync } from "@/libs/wasm/pptx-pdf-core/pptx_pdf_core.js"
import { initSync as initXlsxPdfSync } from "@/libs/wasm/xlsx-pdf-core/xlsx_pdf_core.js"
import { initDocumentCore } from "../../support/document"
import { loadInlineWorker } from "../../support/inline-worker"
import { initTabularCore } from "../../support/tabular"

vi.mock("pdfjs-dist", () => import("pdfjs-dist/legacy/build/pdf.mjs"))
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs"),
}))

const wasmUrl = (path: string) => new URL(`../../../src/libs/wasm/${path}`, import.meta.url)
const fixtureUrl = (name: string) => new URL(`../../support/fixtures/${name}`, import.meta.url)

const result = (name: string) => ({ writeResult: `.amp/in/bench-convert-${name}.json` })
const fastRun = { time: 200, warmupTime: 0, warmupIterations: 1, iterations: 5 }
const slowRun = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

const makeMarkdown = (sections: number) =>
  Array.from({ length: sections }, (_, index) => {
    const section = index + 1

    return [
      `## Section ${section}`,
      "",
      `Paragraph ${section} with **bold** text, *italic* notes, and a [link](https://example.com/${section}).`,
      "",
      "- first item",
      "- second item",
      "",
      "| Name | Value |",
      "| --- | --- |",
      `| row ${section} | ${section * 17} |`,
      "",
      "```txt",
      `const value = ${section}`,
      "```",
    ].join("\n")
  }).join("\n\n")

const makeCsv = (rows: number, columns: number) => {
  const header = Array.from({ length: columns }, (_, column) => `column_${column + 1}`)
  const lines = [header.join(",")]

  for (let row = 1; row <= rows; row++) {
    lines.push(
      Array.from({ length: columns }, (_, column) =>
        column === 0 ? `row-${row}` : column === 1 ? String(row * 17) : `value ${row}-${column}`,
      ).join(","),
    )
  }

  return lines.join("\n")
}

const makeJson = (rows: number, columns: number) =>
  JSON.stringify(
    Array.from({ length: rows }, (_, index) => {
      const row = index + 1
      const record: Record<string, string | number> = {}

      for (let column = 1; column <= columns; column++) {
        record[`column_${column}`] =
          column === 1 ? `row-${row}` : column === 2 ? row * 17 : `value ${row}-${column}`
      }

      return record
    }),
  )

const makeReportPdf = async (pageCount: number) => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
    const page = document.addPage()

    page.drawText(`Report page ${pageNumber} — quarterly revenue and expenses`, { font })

    for (let row = 0; row < 24; row++) {
      const y = 700 - row * 22

      page.drawText(`Item ${row + 1}`, { font, x: 72, y })
      page.drawText(`${(row + 1) * 10}`, { font, x: 220, y })
      page.drawText(`${(row + 1) * 20}`, { font, x: 360, y })
      page.drawText(`${(row + 1) * 30}`, { font, x: 500, y })
    }
  }

  return new File([new Uint8Array(await document.save())], "report.pdf", {
    type: "application/pdf",
  })
}

let markdown: string
let docxFile: File
let reportPdf: File
let csvFile: File
let jsonFile: File
let workbookFile: File
let pptxFile: File
let xlsxFile: File
let inlineWorker: Awaited<ReturnType<typeof loadInlineWorker>>

beforeAll(async () => {
  initDocumentCore()
  initTabularCore()
  initWordPdfSync({ module: readFileSync(wasmUrl("word-pdf-core/word_pdf_core_bg.wasm")) })
  initPptxPdfSync({ module: readFileSync(wasmUrl("pptx-pdf-core/pptx_pdf_core_bg.wasm")) })
  initXlsxPdfSync({ module: readFileSync(wasmUrl("xlsx-pdf-core/xlsx_pdf_core_bg.wasm")) })
  inlineWorker = await loadInlineWorker(() => import("@/features/word-to-pdf/worker"))

  markdown = makeMarkdown(60)

  const word = await convertMarkdownToWord({ markdown })

  docxFile = new File([word.blob], "notes.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  })
  reportPdf = await makeReportPdf(20)

  const csv = makeCsv(2000, 8)
  const json = makeJson(2000, 8)

  csvFile = new File([csv], "data.csv", { type: "text/csv" })
  jsonFile = new File([json], "data.json", { type: "application/json" })
  workbookFile = new File([await convertCsvToXlsx(csv, "Sheet1")], "data.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
  pptxFile = new File([readFileSync(fixtureUrl("pptx-to-pdf.pptx"))], "deck.pptx", {
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  })
  xlsxFile = new File([readFileSync(fixtureUrl("excel-to-pdf.xlsx"))], "book.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  })
}, 120_000)

afterAll(() => {
  vi.unstubAllGlobals()
})

test("converts Markdown and Word documents", { timeout: 120_000 }, async ({ bench }) => {
  vi.stubGlobal("Worker", inlineWorker)

  try {
    await bench.compare(
      bench("Markdown → DOCX · 60 sections", result("markdown-docx"), () =>
        convertMarkdownToWord({ markdown }),
      ),
      bench("Markdown → PDF · 60 sections", result("markdown-pdf"), () =>
        convertMarkdownToPdf({ markdown }),
      ),
      bench("DOCX → Markdown · 60 sections", result("docx-markdown"), () =>
        convertWordToMarkdown(docxFile),
      ),
      bench("DOCX → PDF · 60 sections", result("docx-pdf"), () => convertWordToPdf(docxFile)),
      slowRun,
    )
  } finally {
    vi.unstubAllGlobals()
  }
})

test("converts PDF documents to editable formats", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("PDF → DOCX · 20 pages", result("pdf-docx"), () => convertPdfToWord(reportPdf)),
    bench("PDF → XLSX · 20 pages", result("pdf-xlsx"), () => convertPdfToExcel(reportPdf)),
    bench("PDF → Markdown · 20 pages", result("pdf-markdown"), () =>
      convertPdfToMarkdown({
        file: reportPdf,
        recognizeScannedPages: false,
        preferAccuracy: false,
        onProgress: () => {},
      }),
    ),
    slowRun,
  )
})

test("converts office files to PDF", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("PPTX → PDF · 3 slides", result("pptx-pdf"), () => processPowerPointToPdf(pptxFile)),
    bench("XLSX → PDF · 2 sheets", result("xlsx-pdf"), () =>
      processExcelToPdf({ file: xlsxFile, pageSize: "a4", orientation: "landscape" }),
    ),
    fastRun,
  )
})

test("converts tabular files", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("CSV → XLSX · 2000 rows", result("csv-xlsx"), () =>
      convertCsvExcel({ file: csvFile, mode: "csv-to-excel" }),
    ),
    bench("XLSX → CSV · 2000 rows", result("xlsx-csv"), () =>
      convertCsvExcel({ file: workbookFile, mode: "excel-to-csv" }),
    ),
    bench("JSON → CSV · 2000 rows", result("json-csv"), () =>
      convertJsonCsv({ file: jsonFile, mode: "json-to-csv" }),
    ),
    bench("CSV → JSON · 2000 rows", result("csv-json"), () =>
      convertJsonCsv({ file: csvFile, mode: "csv-to-json" }),
    ),
    slowRun,
  )
})
