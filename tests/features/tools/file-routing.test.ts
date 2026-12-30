import { describe, expect, it } from "vitest"

import { acceptFor, detectInput } from "@/features/tools/file-routing"

const file = (name: string, type = "") => new File([""], name, { type })

describe("file format routing", () => {
  it.each([
    ["/word/to-pdf", "report.docx", "/word/to-pdf", undefined],
    ["/word/to-pdf", "budget.xlsx", "/excel/to-pdf", undefined],
    ["/word/to-pdf", "budget.xlsm", "/excel/to-pdf", undefined],
    ["/excel/to-pdf", "slides.pptx", "/powerpoint/to-pdf", undefined],
    ["/powerpoint/to-pdf", "report.docx", "/word/to-pdf", undefined],
    ["/image/convert", "drawing.svg", "/image/svg-to-image", undefined],
    ["/image/svg-to-image", "photo.JPG", "/image/convert", undefined],
  ])("routes %s with %s to %s", (path, name, target, csv) => {
    expect(detectInput(path as Parameters<typeof detectInput>[0], file(name))).toEqual({
      path: target,
      ...(csv === undefined ? {} : { csv }),
    })
  })

  it.each([
    ["/csv-excel", "table.csv", "/csv-excel", true],
    ["/json-csv", "table.csv", "/csv-excel", true],
    ["/csv-excel", "table.xlsx", "/csv-excel", false],
    ["/json-csv", "table.xlsx", "/csv-excel", false],
    ["/csv-excel", "table.xls", "/csv-excel", false],
    ["/csv-excel", "data.json", "/json-csv", false],
    ["/json-csv", "data.json", "/json-csv", false],
  ])("routes %s with %s to %s (CSV mode: %s)", (path, name, target, csv) => {
    expect(detectInput(path as Parameters<typeof detectInput>[0], file(name))).toEqual({
      path: target,
      csv,
    })
  })

  it("prefers the file extension when a browser reports CSV as an Excel MIME type", () => {
    expect(detectInput("/json-csv", file("table.csv", "application/vnd.ms-excel"))).toEqual({
      path: "/csv-excel",
      csv: true,
    })
    expect(detectInput("/csv-excel", file("table.CSV", "application/vnd.ms-excel"))).toEqual({
      path: "/csv-excel",
      csv: true,
    })
  })

  it("uses MIME types when the file has no extension", () => {
    expect(
      detectInput(
        "/word/to-pdf",
        file("document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      ),
    ).toEqual({ path: "/word/to-pdf" })
    expect(detectInput("/json-csv", file("payload", "application/json"))).toEqual({
      path: "/json-csv",
      csv: false,
    })
  })

  it.each([
    ["/word/to-pdf", "notes.pdf"],
    ["/excel/to-pdf", "legacy.xls"],
    ["/image/convert", "archive.zip"],
    ["/csv-excel", "photo.png"],
    ["/json-csv", "notes.txt"],
  ])("leaves unsupported input %s on %s for the existing error", (path, name) => {
    expect(detectInput(path as Parameters<typeof detectInput>[0], file(name))).toBeUndefined()
  })

  it("accepts every format handled by a group", () => {
    expect(acceptFor("/word/to-pdf")).toContain(".docx")
    expect(acceptFor("/word/to-pdf")).toContain(".xlsx")
    expect(acceptFor("/word/to-pdf")).toContain(".pptx")
    expect(acceptFor("/image/convert")).toContain(".svg")
    expect(acceptFor("/image/convert")).toContain("image/png")
    expect(acceptFor("/csv-excel")).toContain(".csv")
    expect(acceptFor("/csv-excel")).toContain(".xlsx")
    expect(acceptFor("/csv-excel")).toContain(".json")
  })
})
