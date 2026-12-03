import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { MAX_JSON_CSV_BYTES, type JsonCsvMode } from "@/libs/schemas/json-csv"
import { convertJsonCsv } from "./process"
import { useJsonCsvStore } from "./store"

const isJsonFile = (file: File) =>
  file.name.toLowerCase().endsWith(".json") || file.type === "application/json"

const isCsvFile = (file: File) =>
  file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv"

export function useJsonCsv(mode: JsonCsvMode) {
  const { file, result, setFile, setResult, clearResult, reset } = useJsonCsvStore()
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const convert = useMutation({
    mutationFn: convertJsonCsv,
    onSuccess: (output, input) => {
      if (useJsonCsvStore.getState().file === input.file) setResult(output)
    },
  })

  const selectFile = (selected: File | undefined) => {
    if (!selected) return

    convert.reset()
    setSelectionError(null)

    if (selected.size === 0) {
      setSelectionError("This file is empty.")

      return
    }

    if (selected.size > MAX_JSON_CSV_BYTES) {
      setSelectionError(`Files can be at most ${MAX_JSON_CSV_BYTES / 1024 / 1024} MB.`)

      return
    }

    if (mode === "json-to-csv" && !isJsonFile(selected)) {
      setSelectionError("Choose a JSON file.")

      return
    }

    if (mode === "csv-to-json" && !isCsvFile(selected)) {
      setSelectionError("Choose a CSV file.")

      return
    }

    setFile(selected)
  }

  const clear = () => {
    convert.reset()
    setSelectionError(null)
    reset()
  }

  return {
    file,
    result,
    selectionError,
    convert,
    selectFile,
    clear,
    clearResult,
  }
}
