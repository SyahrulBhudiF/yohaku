import { create } from "zustand"

import type { JsonCsvOutput } from "@/libs/schemas/json-csv"

export type JsonCsvResult = JsonCsvOutput & {
  readonly url: string
}

const revoke = (url: string | null | undefined) => {
  if (url) URL.revokeObjectURL(url)
}

interface JsonCsvState {
  readonly file: File | null
  readonly result: JsonCsvResult | null
  readonly setFile: (file: File | null) => void
  readonly setResult: (output: JsonCsvOutput) => void
  readonly clearResult: () => void
  readonly reset: () => void
}

export const useJsonCsvStore = create<JsonCsvState>()((set, get) => ({
  file: null,
  result: null,
  setFile: (file) => {
    revoke(get().result?.url)
    set({ file, result: null })
  },
  setResult: (output) => {
    revoke(get().result?.url)
    set({ result: { ...output, url: URL.createObjectURL(output.blob) } })
  },
  clearResult: () => {
    revoke(get().result?.url)
    set({ result: null })
  },
  reset: () => {
    revoke(get().result?.url)
    set({ file: null, result: null })
  },
}))
