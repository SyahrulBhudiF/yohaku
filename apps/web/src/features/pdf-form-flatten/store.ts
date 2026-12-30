import { create } from "zustand"

export interface PdfFormFlattenFile {
  readonly id: string
  readonly file: File
  readonly name: string
  readonly size: number
}

export interface PdfFormFlattenResult {
  readonly url: string
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
  readonly fieldCount: number
  readonly pageCount: number
}

type ResultInput = Omit<PdfFormFlattenResult, "url"> & { readonly blob: Blob }

const revoke = (url: string | null | undefined) => {
  if (url) URL.revokeObjectURL(url)
}

interface PdfFormFlattenState {
  readonly file: PdfFormFlattenFile | null
  readonly result: PdfFormFlattenResult | null
  readonly setFile: (file: PdfFormFlattenFile | null) => void
  readonly setResult: (result: ResultInput) => void
  readonly clearResult: () => void
  readonly reset: () => void
}

export const usePdfFormFlattenStore = create<PdfFormFlattenState>()((set, get) => ({
  file: null,
  result: null,
  setFile: (file) => {
    revoke(get().result?.url)
    set({ file, result: null })
  },
  setResult: ({ blob, ...result }) => {
    revoke(get().result?.url)
    set({ result: { ...result, url: URL.createObjectURL(blob) } })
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
