import { JsonCsvError } from "@/infrastructure/errors/json-csv"

const stripBom = (value: string) => (value.charCodeAt(0) === 0xfeff ? value.slice(1) : value)

const parseRows = (source: string) => {
  const text = stripBom(source)
  const rows: Array<Array<string>> = []
  let row: Array<string> = []
  let field = ""
  let quoted = false
  let index = 0

  while (index < text.length) {
    const char = text[index]!

    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 2
        } else {
          quoted = false
          index += 1
        }
      } else {
        field += char
        index += 1
      }

      continue
    }

    if (char === '"' && field.length === 0) {
      quoted = true
      index += 1
      continue
    }

    if (char === ",") {
      row.push(field)
      field = ""
      index += 1
      continue
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && text[index + 1] === "\n") {
        index += 1
      }

      row.push(field)
      rows.push(row)
      row = []
      field = ""
      index += 1
      continue
    }

    field += char
    index += 1
  }

  if (quoted) {
    throw new JsonCsvError({ message: "CSV contains an unclosed quoted field." })
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((value) => value.some((cell) => cell.length > 0))
}

const uniqueHeader = (row: ReadonlyArray<string>) => {
  const header = row.map((name, index) => name.trim() || `column_${index + 1}`)
  const seen = new Set<string>()

  for (const name of header) {
    if (seen.has(name)) {
      throw new JsonCsvError({ message: `The CSV header repeats "${name}".` })
    }

    seen.add(name)
  }

  return header
}

export const csvToJson = (source: string) => {
  const [headerRow, ...dataRows] = parseRows(source)

  if (!headerRow || headerRow.length === 0) {
    throw new JsonCsvError({ message: "The CSV needs a header row." })
  }

  const header = uniqueHeader(headerRow)
  const records = dataRows.map((row, index) => {
    if (row.length > header.length) {
      throw new JsonCsvError({
        message: `CSV row ${index + 2} has more columns than the header.`,
      })
    }

    const record: Record<string, string> = Object.create(null)

    for (const [columnIndex, name] of header.entries()) {
      record[name] = row[columnIndex] ?? ""
    }

    return record
  })

  return {
    content: `${JSON.stringify(records, null, 2)}\n`,
    rows: records.length,
    columns: header.length,
  }
}

const formatCell = (value: unknown) => {
  if (value === null || value === undefined) {
    return ""
  }

  if (typeof value === "string") {
    return value
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value)
  }

  return JSON.stringify(value) ?? ""
}

const escapeCsv = (value: string) => {
  if (!/[",\r\n]/.test(value)) {
    return value
  }

  return `"${value.replaceAll('"', '""')}"`
}

export const jsonToCsv = (source: string) => {
  let parsed: unknown

  try {
    parsed = JSON.parse(stripBom(source))
  } catch {
    throw new JsonCsvError({ message: "This file is not valid JSON." })
  }

  if (!Array.isArray(parsed)) {
    throw new JsonCsvError({ message: "JSON must be an array of objects." })
  }

  if (parsed.length === 0) {
    throw new JsonCsvError({ message: "The JSON array is empty." })
  }

  const objects: Array<Record<string, unknown>> = []

  for (const item of parsed) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new JsonCsvError({ message: "Every item in the JSON array must be an object." })
    }

    objects.push(item as Record<string, unknown>)
  }

  const columns: Array<string> = []

  for (const object of objects) {
    for (const key of Object.keys(object)) {
      if (!columns.includes(key)) {
        columns.push(key)
      }
    }
  }

  if (columns.length === 0) {
    throw new JsonCsvError({ message: "The JSON objects have no fields." })
  }

  const rows = [
    columns,
    ...objects.map((object) => columns.map((column) => formatCell(object[column]))),
  ]

  return {
    content: `${rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n")}\r\n`,
    rows: objects.length,
    columns: columns.length,
  }
}
