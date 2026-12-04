import { useMutation, useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { isPdfFile } from "@/features/pdf-tools/validation"
import { inspectPdfForm, processPdfFormFill } from "./process"
import { usePdfFormFillStore } from "./store"

export function usePdfFormFill() {
  const file = usePdfFormFillStore((state) => state.file)
  const result = usePdfFormFillStore((state) => state.result)
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const inspection = useQuery({
    queryKey: ["pdf-form-fill-inspection", file?.id ?? "none"],
    queryFn: () => inspectPdfForm(file!.file),
    enabled: file !== null,
    staleTime: Infinity,
    retry: false,
  })
  const fill = useMutation({
    mutationFn: ({
      source,
      values,
    }: {
      readonly source: File
      readonly values: Parameters<typeof processPdfFormFill>[1]
      readonly id: string
    }) => processPdfFormFill(source, values),
    onSuccess: (output, input) => {
      if (usePdfFormFillStore.getState().file?.id === input.id) {
        usePdfFormFillStore.getState().setResult(output)
      }
    },
  })

  // architecture: external synchronization (route unmount cleanup)
  useEffect(
    () => () => {
      usePdfFormFillStore.getState().reset()
    },
    [],
  )

  const selectFile = (selected: File | undefined) => {
    if (!selected) return

    fill.reset()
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

    usePdfFormFillStore.getState().setFile({
      id: globalThis.crypto.randomUUID(),
      file: selected,
      name: selected.name,
      size: selected.size,
    })
  }

  const removeFile = () => {
    fill.reset()
    usePdfFormFillStore.getState().reset()
    setSelectionError(null)
  }

  return {
    file,
    result,
    inspection,
    fill,
    error: selectionError ?? inspection.error?.message ?? fill.error?.message ?? null,
    selectFile,
    removeFile,
    clearResult: () => {
      fill.reset()
      usePdfFormFillStore.getState().clearResult()
    },
  }
}
