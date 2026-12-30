import { JsonCsvError } from "@/infrastructure/errors/json-csv"
import { convertCsvToJson, convertJsonToCsv } from "@/libs/utils/tabular-wasm"

export const csvToJson = async (source: string) => {
  try {
    return await convertCsvToJson(source)
  } catch (cause) {
    throw new JsonCsvError({
      message: cause instanceof Error ? cause.message : "Could not convert this CSV into JSON.",
    })
  }
}

export const jsonToCsv = async (source: string) => {
  try {
    return await convertJsonToCsv(source)
  } catch (cause) {
    throw new JsonCsvError({
      message: cause instanceof Error ? cause.message : "Could not convert this JSON into CSV.",
    })
  }
}
