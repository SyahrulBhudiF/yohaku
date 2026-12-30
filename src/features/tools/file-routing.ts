import type { ToolDefinition } from "./registry"

const workbook = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export const inputs = {
  "/word/to-pdf": ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "/excel/to-pdf": `${workbook},.xlsm,application/vnd.ms-excel.sheet.macroenabled.12`,
  "/powerpoint/to-pdf":
    ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "/csv-excel": `${workbook},.xls,application/vnd.ms-excel`,
  "/json-csv": ".json,application/json",
  "/image/convert":
    "image/png,image/jpeg,image/webp,image/avif,image/gif,image/tiff,image/heic,image/heif,.png,.jpg,.jpeg,.webp,.avif,.gif,.tif,.tiff,.heic,.heif",
  "/image/svg-to-image": ".svg,image/svg+xml",
} satisfies Partial<Record<NonNullable<ToolDefinition["to"]>, string>>

export type InputPath = keyof typeof inputs

const office = ["/word/to-pdf", "/excel/to-pdf", "/powerpoint/to-pdf"] as const
const data = ["/csv-excel", "/json-csv"] as const
const images = ["/image/convert", "/image/svg-to-image"] as const

const pathsFor = (path: InputPath) => {
  if (path === "/csv-excel" || path === "/json-csv") return data
  if (path === "/image/convert" || path === "/image/svg-to-image") return images

  return office
}

export const acceptFor = (path: InputPath) => {
  const paths = pathsFor(path)

  return paths.map((to) => inputs[to]).join(",") + (paths === data ? ",.csv,text/csv" : "")
}

export interface DetectedInput {
  readonly path: InputPath
  // The data converter has a direction for each file format, including CSV.
  readonly csv?: boolean
}

const tokensFor = (file: File) => {
  const extension = /\.[^.]+$/.exec(file.name.toLowerCase())?.[0]

  // Prefer the extension over the application/vnd.ms-excel MIME type that
  // some systems assign to CSV files.
  return [extension, file.type.toLowerCase()].filter((token): token is string => Boolean(token))
}

export const detectInput = (path: InputPath, file: File): DetectedInput | undefined => {
  const paths = pathsFor(path)

  for (const token of tokensFor(file)) {
    if (paths === data) {
      if (token === ".csv" || token === "text/csv") return { path: "/csv-excel", csv: true }

      if (
        token === ".xlsx" ||
        token === ".xls" ||
        token === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        token === "application/vnd.ms-excel"
      ) {
        return { path: "/csv-excel", csv: false }
      }

      if (token === ".json" || token === "application/json")
        return { path: "/json-csv", csv: false }
    } else {
      const target = paths.find((to) => inputs[to].split(",").includes(token))

      if (target) return { path: target }
    }
  }

  return undefined
}
