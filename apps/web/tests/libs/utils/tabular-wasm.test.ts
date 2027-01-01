import { strFromU8, unzipSync } from "fflate"
import { beforeAll, describe, expect, it } from "vitest"
import * as XLSX from "xlsx"

import { convertCsvToXlsx, convertJsonToXlsx, openXlsxWorkbook } from "@/libs/utils/tabular-wasm"
import { initTabularCore } from "../../support/tabular"

beforeAll(initTabularCore)

const sheetXml = (bytes: Uint8Array) => strFromU8(unzipSync(bytes)["xl/worksheets/sheet1.xml"]!)

const workbookCsv = async (bytes: Uint8Array, index = 0) => {
  const book = await openXlsxWorkbook(bytes)

  try {
    return book.sheetCsv(index)
  } finally {
    book.free()
  }
}

describe("Blood tabular core", () => {
  it("round-trips wide characters and widens their column", async () => {
    const bytes = await convertCsvToXlsx("name,city\nAda,東京都渋谷区\n", "Places")

    expect(await workbookCsv(bytes)).toBe("name,city\nAda,東京都渋谷区")
    expect(sheetXml(bytes)).toContain('width="14.832031"')

    const ascii = await convertCsvToXlsx("name,city\nAda,abcdef\n", "Places")

    expect(sheetXml(ascii)).toContain('width="12.832031"')
    expect(sheetXml(ascii)).not.toContain('width="14.832031"')
  })

  it("reads the cached value of a formula cell", async () => {
    const sheet = XLSX.utils.aoa_to_sheet([["total"], [0]])

    sheet.A2 = { t: "n", f: "1+2", v: 3 }

    const workbook = XLSX.utils.book_new()

    XLSX.utils.book_append_sheet(workbook, sheet, "Totals")

    const bytes = new Uint8Array(
      XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer,
    )

    expect(await workbookCsv(bytes)).toBe("total\n3")
  })

  it("keeps JSON sheet rows and typed cells", async () => {
    const bytes = await convertJsonToXlsx(
      JSON.stringify([
        {
          name: "Notes",
          rows: [
            ["label", "done"],
            ["ship it", true],
          ],
        },
      ]),
    )

    expect(await workbookCsv(bytes)).toBe("label,done\nship it,TRUE")
  })
})
