import { create } from "zustand"

import type { BatchCompressOutput, BatchImageInputFile } from "@/libs/schemas/image"
import type { ProcessImageOutput } from "./process"
import { newImageId } from "./store"

export type BatchImageEntry = BatchImageInputFile & { readonly previewUrl: string }

export type BatchCompressResult = Omit<BatchCompressOutput, "blob"> & { readonly url: string }

type ImageSelectionOutput = BatchCompressOutput | ProcessImageOutput

const revoke = (url: string | null | undefined) => {
  if (url) {
    URL.revokeObjectURL(url)
  }
}

interface ImageSelectionState<Output extends ImageSelectionOutput> {
  readonly files: Array<BatchImageEntry>
  readonly result:
    | (Output extends unknown ? Omit<Output, "blob"> & { readonly url: string } : never)
    | null
  readonly addFiles: (files: ReadonlyArray<File>) => void
  readonly removeFile: (id: string) => void
  readonly setResult: (result: Output) => void
  readonly clearResult: () => void
  readonly reset: () => void
}

const createImageSelectionStore = <Output extends ImageSelectionOutput>() =>
  create<ImageSelectionState<Output>>()((set, get) => ({
    files: [],
    result: null,
    addFiles: (incoming) => {
      revoke(get().result?.url)

      const entries = incoming.map((file) => ({
        id: newImageId(),
        file,
        name: file.name,
        size: file.size,
        previewUrl: URL.createObjectURL(file),
      }))

      set({ files: [...get().files, ...entries], result: null })
    },
    removeFile: (id) => {
      const entry = get().files.find((file) => file.id === id)

      if (entry) {
        revoke(entry.previewUrl)
      }

      revoke(get().result?.url)
      set({ files: get().files.filter((file) => file.id !== id), result: null })
    },
    setResult: ({ blob, ...result }) => {
      revoke(get().result?.url)
      set({
        result: {
          ...result,
          url: URL.createObjectURL(blob),
        } as ImageSelectionState<Output>["result"],
      })
    },
    clearResult: () => {
      revoke(get().result?.url)
      set({ result: null })
    },
    reset: () => {
      for (const entry of get().files) {
        revoke(entry.previewUrl)
      }

      revoke(get().result?.url)
      set({ files: [], result: null })
    },
  }))

export const useBatchCompressStore = createImageSelectionStore<BatchCompressOutput>()
export const useConvertStore = createImageSelectionStore<ImageSelectionOutput>()
export const useCompressStore = createImageSelectionStore<ImageSelectionOutput>()

export type ImageToolStore = typeof useConvertStore
