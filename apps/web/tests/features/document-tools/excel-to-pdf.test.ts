import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

import { strToU8, unzipSync, zipSync } from "fflate"
import { PDFDocument, PDFRawStream } from "pdf-lib"
import { assert, describe, expect, it } from "vitest"

import { convert_xlsx_to_pdf, initSync } from "@/libs/wasm/xlsx-pdf-core/xlsx_pdf_core.js"

import { extractPdfText } from "../../support/pdf"

const wasmPath = new URL(
  "../../../src/libs/wasm/xlsx-pdf-core/xlsx_pdf_core_bg.wasm",
  import.meta.url,
)
const fixturePath = new URL("../../support/fixtures/excel-to-pdf.xlsx", import.meta.url)

initSync({ module: readFileSync(wasmPath) })

const convert = (pageSize = "a4", orientation = "landscape") =>
  convert_xlsx_to_pdf(new Uint8Array(readFileSync(fixturePath)), pageSize, orientation)

// DejaVu Sans subset (SIL Open Font License 1.1) with the glyphs used below:
// Cyrillic, Latin Extended-A, Greek, arrows, and the Latin letters around them.
const SUBSET_FONT = Uint8Array.from(
  Buffer.from(
    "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",
    "base64",
  ),
)

const unicodeWorkbook = () => {
  const files = unzipSync(readFileSync(fixturePath))
  const rows = [
    `<row r="1"><c r="A1" t="str"><v>Name</v></c><c r="B1" t="str"><v>Note</v></c></row>`,
    `<row r="2"><c r="A2" t="str"><v>Журнал</v></c><c r="B2" t="str"><v>Łódź</v></c></row>`,
    `<row r="3"><c r="A3" t="str"><v>Café → ok</v></c><c r="B3" t="str"><v>Ωmega</v></c></row>`,
  ].join("")

  files["xl/worksheets/sheet1.xml"] = strToU8(
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`,
  )

  return zipSync(files)
}

describe("xlsx-pdf-core", () => {
  it("writes one page per sheet", async () => {
    const document = await PDFDocument.load(convert())
    const first = document.getPage(0)

    expect(document.getPageCount()).toBe(2)
    expect(first.getWidth()).toBeCloseTo(841.89, 1)
    expect(first.getHeight()).toBeCloseTo(595.28, 1)
  })

  it("supports portrait pages", async () => {
    const document = await PDFDocument.load(convert("a4", "portrait"))
    const first = document.getPage(0)

    expect(first.getWidth()).toBeCloseTo(595.28, 1)
    expect(first.getHeight()).toBeCloseTo(841.89, 1)
  })

  it("fits merged titles across columns, repeats headers and omits covered values", async () => {
    const files = unzipSync(readFileSync(fixturePath))
    const title = "Quarterly revenue by location and business unit"

    files["xl/worksheets/sheet1.xml"] = strToU8(`
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
          <row r="1"><c r="A1" t="str"><v>${title}</v></c><c r="B1"><v>9999</v></c></row>
          <row r="2"><c r="A2"><v>1111</v></c><c r="B2"><v>8888</v></c></row>
          <row r="3"><c r="B3"><v>7777</v></c><c r="J3"><v>2222</v></c></row>
          <row r="50"><c r="A50"><v>3333</v></c></row>
        </sheetData>
        <mergeCells><mergeCell ref="A1:D1"/><mergeCell ref="A2:B3"/></mergeCells>
      </worksheet>`)

    const pdf = await PDFDocument.load(convert_xlsx_to_pdf(zipSync(files), "a4", "landscape"))
    const streams = pdf
      .getPages()
      .slice(0, 2)
      .map((page) => {
        const stream = page.node.Contents()

        assert(stream instanceof PDFRawStream)

        return inflateSync(stream.getContents()).toString("latin1")
      })

    for (const stream of streams) {
      expect(stream).toContain(`(${title}) Tj`)
      expect(stream).not.toMatch(/\((9999|8888|7777)\) Tj/)
    }

    expect(streams[0]).toContain("(1111) Tj")
    expect(streams[0]).toContain("(2222) Tj")
    expect(streams[1]).toContain("(3333) Tj")
  })

  it("keeps the standard fonts when every cell fits Windows-1252", () => {
    const workbook = new Uint8Array(readFileSync(fixturePath))
    const plain = convert_xlsx_to_pdf(workbook, "a4", "landscape")
    const withFont = convert_xlsx_to_pdf(workbook, "a4", "landscape", SUBSET_FONT)

    expect(Buffer.from(plain).toString("latin1")).not.toContain("/Type0")
    expect(Buffer.from(withFont).equals(Buffer.from(plain))).toBe(true)
  })

  it("draws text outside Windows-1252 with an embedded Identity-H font", async () => {
    const workbook = unicodeWorkbook()
    const plain = await extractPdfText(convert_xlsx_to_pdf(workbook, "a4", "landscape"))

    expect(plain.join(" ")).toContain("Name")
    expect(plain.join(" ")).not.toContain("Журнал")

    const embedded = convert_xlsx_to_pdf(workbook, "a4", "landscape", SUBSET_FONT)
    const raw = Buffer.from(embedded).toString("latin1")

    expect(raw).toContain("/Subtype /Type0")
    expect(raw).toContain("/Encoding /Identity-H")
    expect(raw).toContain("/Subtype /CIDFontType2")
    expect(raw).toContain("/CIDToGIDMap /Identity")
    expect(raw).toContain("/FontFile2")
    expect(raw).toContain("begincmap")

    const text = (await extractPdfText(embedded)).join(" ")

    expect(text).toContain("Журнал")
    expect(text).toContain("Łódź")
    expect(text).toContain("Café → ok")
    expect(text).toContain("Ωmega")

    const document = await PDFDocument.load(embedded)

    expect(document.getPageCount()).toBe(2)
  })

  it("rejects files that are not workbooks", () => {
    expect(() => convert_xlsx_to_pdf(new Uint8Array([1, 2, 3]), "a4", "landscape")).toThrow(
      /readable/,
    )
  })
})
