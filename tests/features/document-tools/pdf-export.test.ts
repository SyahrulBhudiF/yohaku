import * as XLSX from "xlsx"
import { unzipSync, strFromU8 } from "fflate"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { convertPdfToExcel } from "@/features/pdf-to-excel/process"
import { createExcelBlob } from "@/features/pdf-to-excel/workbook"
import { createWordBlob } from "@/features/pdf-to-word/document"
import { convertPdfToWord } from "@/features/pdf-to-word/process"
import type { ExtractedPdfText } from "@/libs/utils/pdf/extract-text-rows"
import { initTabularCore } from "../../support/tabular"

beforeAll(initTabularCore)

vi.mock("pdfjs-dist", () => import("pdfjs-dist/legacy/build/pdf.mjs"))
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: import.meta.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs"),
}))

const pages: ExtractedPdfText = {
  pageCount: 2,
  pages: [
    [
      {
        y: 720,
        cells: [
          { x: 72, text: "Item" },
          { x: 220, text: "Amount" },
        ],
        text: "Item\tAmount",
      },
      {
        y: 690,
        cells: [
          { x: 72, text: "Recycled office paper" },
          { x: 220, text: "120" },
        ],
        text: "Recycled office paper\t120",
      },
    ],
    [{ y: 720, cells: [{ x: 72, text: "Page two" }], text: "Page two" }],
  ],
}

describe("PDF document exports", () => {
  it("extracts selectable PDF text in order into downloadable DOCX and XLSX files", async () => {
    const document = await PDFDocument.create()
    const font = await document.embedFont(StandardFonts.Helvetica)

    for (const text of ["First report", "Second report"]) {
      document.addPage().drawText(text, { x: 72, y: 720, font, size: 12 })
    }

    const file = new File([new Uint8Array(await document.save())], "reports.pdf", {
      type: "application/pdf",
    })
    const word = await convertPdfToWord(file)
    const excel = await convertPdfToExcel(file)
    const entries = unzipSync(new Uint8Array(await word.blob.arrayBuffer()))
    const xml = strFromU8(entries["word/document.xml"]!)
    const workbook = XLSX.read(await excel.blob.arrayBuffer(), { type: "array" })

    expect(word).toMatchObject({ fileName: "reports.docx", pages: 2, inputBytes: file.size })
    expect(xml).toMatch(/First report.*pageBreakBefore.*Second report/s)
    expect(excel).toMatchObject({ fileName: "reports.xlsx", pages: 2, inputBytes: file.size })
    expect(workbook.SheetNames).toEqual(["Page 1", "Page 2"])
    expect(workbook.Sheets["Page 1"]?.A1?.v).toBe("First report")
    expect(workbook.Sheets["Page 2"]?.A1?.v).toBe("Second report")
  })

  it("rejects empty PDFs and non-PDF files at both export boundaries", async () => {
    const empty = new File([], "empty.pdf", { type: "application/pdf" })
    const unrelated = new File(["notes"], "notes.txt", { type: "text/plain" })

    await expect(convertPdfToWord(empty)).rejects.toMatchObject({ _tag: "PdfToWordError" })
    await expect(convertPdfToExcel(empty)).rejects.toMatchObject({ _tag: "PdfToExcelError" })
    await expect(convertPdfToWord(unrelated)).rejects.toMatchObject({ _tag: "PdfInvalidFileError" })
    await expect(convertPdfToExcel(unrelated)).rejects.toMatchObject({
      _tag: "PdfInvalidFileError",
    })
  })

  it("creates an editable DOCX with the text and source page breaks", async () => {
    const blob = await createWordBlob(pages)
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const documentXml = strFromU8(files["word/document.xml"]!)

    expect(documentXml).toContain("Recycled office paper")
    expect(documentXml).toContain("Page two")
    expect(documentXml).toContain("pageBreakBefore")
  })

  it("creates one worksheet per page and keeps inferred columns", async () => {
    const blob = await createExcelBlob(pages)
    const workbook = XLSX.read(await blob.arrayBuffer(), { type: "array", cellStyles: true })
    const firstPage = workbook.Sheets["Page 1"]!

    expect(workbook.SheetNames).toEqual(["Page 1", "Page 2"])
    expect(firstPage.A1?.v).toBe("Item")
    expect(firstPage.A2?.v).toBe("Recycled office paper")
    expect(firstPage.B2?.v).toBe("120")
    expect(firstPage["!cols"]?.[0]?.wch).toBe(23)
  })
})
