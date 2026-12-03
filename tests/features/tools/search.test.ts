import { describe, expect, it } from "vitest"

import { searchTools } from "@/features/tools/search"

describe("tool search", () => {
  it.each([
    ["HEIC", "/image/convert"],
    [".heif → .jpg", "/image/convert"],
    ["how to convert PDF to img online", "/pdf/to-image"],
    ["ubah JPG ke PDF", "/image/to-pdf"],
    ["kompres img", "/image/compress"],
    ["putar foto", "/image/resize"],
    ["md to docx", "/markdown/to-word"],
    ["pdf to doc", "/pdf/to-word"],
    ["pdf2img", "/pdf/to-image"],
    ["png to ico", "/image/favicon"],
    ["csv to json", "/json-csv"],
    ["compres png", "/image/compress"],
    ["pdf to imge", "/pdf/to-image"],
    ["resizee foto", "/image/resize"],
  ])("ranks %s for the relevant route", (query, route) => {
    expect(searchTools(query).matches[0]?.to).toBe(route)
  })

  it.each(["jpg to heic", "heic to text", "svg to avif", "pdf to mp3"])(
    "does not suggest unsupported conversion %s",
    (query) => {
      expect(searchTools(query)).toEqual({ matches: [], isConversion: true })
    },
  )
})
