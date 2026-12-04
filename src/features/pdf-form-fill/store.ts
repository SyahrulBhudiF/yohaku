import { create } from "zustand"

export interface PdfFormFile {
  readonly id: string
  readonly file: File
  readonly name: string
  readonly size: number
}

export interface PdfFormFillResult {
  readonly url: string
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
}

type ResultInput = Omit<PdfFormFillResult, "url"> & { readonly blob: Blob }

const revoke = (url: string | null | undefined) => {
  if (url) URL.revokeObjectURL(url)
}

interface PdfFormFillState {
  readonly file: PdfFormFile | null
  readonly result: PdfFormFillResult | null
  readonly setFile: (file: PdfFormFile | null) => void
  readonly setResult: (result: ResultInput) => void
  readonly clearResult: () => void
  readonly reset: () => void
}

export const usePdfFormFillStore = create<PdfFormFillState>()((set, get) => ({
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
