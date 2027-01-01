import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

import { strToU8, unzipSync, zipSync } from "fflate"
import { PDFDocument, PDFRawStream } from "pdf-lib"
import { assert, describe, expect, it } from "vitest"

import { convert_xlsx_to_pdf, initSync } from "@/libs/wasm/xlsx-pdf-core/xlsx_pdf_core.js"

const wasmPath = new URL(
  "../../../src/libs/wasm/xlsx-pdf-core/xlsx_pdf_core_bg.wasm",
  import.meta.url,
)
const fixturePath = new URL("../../support/fixtures/excel-to-pdf.xlsx", import.meta.url)

initSync({ module: readFileSync(wasmPath) })

const convert = (pageSize = "a4", orientation = "landscape") =>
  convert_xlsx_to_pdf(new Uint8Array(readFileSync(fixturePath)), pageSize, orientation)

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

  it("rejects files that are not workbooks", () => {
    expect(() => convert_xlsx_to_pdf(new Uint8Array([1, 2, 3]), "a4", "landscape")).toThrow(
      /readable/,
    )
  })
})
