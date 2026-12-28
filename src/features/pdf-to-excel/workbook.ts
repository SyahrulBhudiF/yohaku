import type { ExtractedPdfText } from "@/libs/utils/pdf/extract-text-rows"
import { convertJsonToXlsx } from "@/libs/utils/tabular-wasm"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export const createExcelBlob = async (pages: ExtractedPdfText) => {
  const sheets = pages.pages.map((rows, index) => ({
    name: `Page ${index + 1}`,
    rows: rows.map((row) => row.cells.map((cell) => cell.text)),
  }))
  const bytes = await convertJsonToXlsx(JSON.stringify(sheets))

  return new Blob([bytes], { type: XLSX_MIME })
}
