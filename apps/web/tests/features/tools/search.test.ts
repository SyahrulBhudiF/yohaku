import { describe, expect, it } from "vitest"

import { searchTools } from "@/features/tools/search"

describe("tool search", () => {
  it.each([
    ["Office to PDF", "/word/to-pdf"],
    ["Data converter", "/csv-excel"],
    ["Batch compress images", "/image/compress"],
    ["HEIC", "/image/convert"],
    [".heif → .jpg", "/image/convert"],
    ["how to convert PDF to img online", "/pdf/to-image"],
    ["ubah JPG ke PDF", "/image/to-pdf"],
    ["kompres img", "/image/compress"],
    ["putar foto", "/image/resize"],
    ["md to docx", "/markdown/to-word"],
    ["pdf to word", "/pdf/to-word"],
    ["pdf2img", "/pdf/to-image"],
    ["png to ico", "/image/favicon"],
    ["png to icon", "/image/favicon"],
    ["app icon generator", "/image/favicon"],
    ["wo", "/pdf/to-word"],
    ["wor", "/pdf/to-word"],
    ["word", "/pdf/to-word"],
    ["ex", "/pdf/to-excel"],
    ["po", "/powerpoint/to-pdf"],
    ["wo to pdf", "/word/to-pdf"],
    ["ex to pdf", "/excel/to-pdf"],
    ["jp", "/image/convert"],
    ["he", "/image/convert"],
    ["hei", "/image/convert"],
    ["pd", "/image/to-pdf"],
    ["pn", "/image/svg-to-image"],
    ["sc", "/qr-code"],
    ["sca", "/qr-code"],
    ["sv", "/image/svg-to-image"],
    ["ti", "/image/convert"],
    ["csv to json", "/json-csv"],
    ["xls to csv", "/csv-excel"],
    ["xlsm to pdf", "/excel/to-pdf"],
    ["compres png", "/image/compress"],
    ["compess png", "/image/compress"],
    ["pdf to imge", "/pdf/to-image"],
    ["resizee foto", "/image/resize"],
  ])("ranks %s for the relevant route", (query, route) => {
    expect(searchTools(query).matches[0]?.to).toBe(route)
  })

  it.each([
    "jpg to heic",
    "heic to text",
    "heic to ico",
    "svg to avif",
    "pdf to mp3",
    "pdf to .doc",
    ".ppt to pdf",
    ".xls to pdf",
    "csv to .xls",
    "pdf to .xlsxz",
  ])("does not suggest unsupported conversion %s", (query) => {
    expect(searchTools(query)).toEqual({ matches: [], isConversion: true })
  })

  it("finds both scanners for a bare scan query", () => {
    const routes = searchTools("scan").matches.map((tool) => tool.to)

    expect(routes.slice(0, 2)).toEqual(["/qr-code", "/barcode"])
  })

  it.each([
    ["scan barcode", "/barcode"],
    ["scan qr code", "/qr-code"],
    ["scan bar code", "/barcode"],
    ["scan barcode png", "/barcode"],
    ["scan qr jpg", "/qr-code"],
    ["scanned pdf", "/pdf/to-word"],
    ["pindai qr", "/qr-code"],
    ["baca barcode", "/barcode"],
  ])("ranks %s for the relevant scanner", (query, route) => {
    expect(searchTools(query).matches[0]?.to).toBe(route)
  })

  it("finds every OCR-capable PDF converter for a scanned PDF query", () => {
    const routes = searchTools("scanned pdf").matches.map((tool) => tool.to)

    expect(routes).toEqual(
      expect.arrayContaining(["/pdf/to-word", "/pdf/to-excel", "/pdf/to-markdown"]),
    )
  })

  it.each(["HEIC", ".heif", "he", "hei"])("only includes tools that handle %s", (query) => {
    expect(searchTools(query).matches.map((tool) => tool.to)).toEqual([
      "/image/convert",
      "/image/compress",
      "/image/resize",
      "/image/to-pdf",
    ])
  })

  it.each([
    "scan heic",
    "scan barcode heic",
    "scann heic",
    "watermark gif",
    "ocr tiff",
    "metadata webp",
  ])("does not suggest a tool for %s when the input is unsupported", (query) => {
    expect(searchTools(query).matches).toEqual([])
  })

  it("does not invent a match for an unknown short prefix", () => {
    expect(searchTools("sd").matches).toEqual([])
  })
})
