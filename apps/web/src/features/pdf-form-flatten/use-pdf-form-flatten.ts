import { useMutation } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { isPdfFile } from "@/features/pdf-tools/validation"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { processPdfFormFlatten } from "./process"
import { usePdfFormFlattenStore } from "./store"

export function usePdfFormFlatten() {
  const file = usePdfFormFlattenStore((state) => state.file)
  const result = usePdfFormFlattenStore((state) => state.result)
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const flatten = useMutation({
    mutationFn: processPdfFormFlatten,
    onMutate: () => usePdfFormFlattenStore.getState().clearResult(),
    onSuccess: (output, source) => {
      if (usePdfFormFlattenStore.getState().file?.file === source) {
        usePdfFormFlattenStore.getState().setResult(output)
      }
    },
  })

  // architecture: external synchronization (route unmount cleanup)
  useEffect(
    () => () => {
      usePdfFormFlattenStore.getState().reset()
    },
    [],
  )

  const selectFile = (selected: File | undefined) => {
    if (!selected) return

    flatten.reset()
    setSelectionError(null)

    if (!isPdfFile(selected)) {
      setSelectionError("Choose a PDF file.")

      return
    }

    if (selected.size === 0 || selected.size > MAX_PDF_BYTES) {
      setSelectionError(
        selected.size === 0
          ? "This PDF is empty."
          : `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
      )

      return
    }

    usePdfFormFlattenStore.getState().setFile({
      id: globalThis.crypto.randomUUID(),
      file: selected,
      name: selected.name,
      size: selected.size,
    })
  }

  const removeFile = () => {
    flatten.reset()
    usePdfFormFlattenStore.getState().reset()
    setSelectionError(null)
  }

  return {
    file,
    result,
    flatten,
    error: selectionError ?? flatten.error?.message ?? null,
    selectFile,
    removeFile,
  }
}
