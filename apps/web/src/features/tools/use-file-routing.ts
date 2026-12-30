import { useNavigate } from "@tanstack/react-router"
import { useEffect, useEffectEvent, useState } from "react"
import { create } from "zustand"

import { useLocale } from "@/libs/stores/locale"
import { type DetectedInput, detectInput, type InputPath } from "./file-routing"

type Selection = DetectedInput & { files: readonly File[] }
const useSelection = create<{ pending: Selection | null }>(() => ({ pending: null }))

export const useIncomingFiles = (path: InputPath) => useSelection((s) => s.pending?.path === path)

export interface FileRouting {
  path: InputPath
  csv?: { active: boolean; toggle: () => void }
}

export function useFileRouting(
  routing: FileRouting | undefined,
  select: (files: readonly File[]) => void,
) {
  const navigate = useNavigate()
  const id = useLocale((state) => state.locale === "id")
  const [error, setError] = useState<string | null>(null)
  const incoming = useSelection((s) => (s.pending?.path === routing?.path ? s.pending : null))
  const csvActive = routing?.csv?.active
  const selectIncoming = useEffectEvent((files: readonly File[]) => select(files))
  const toggleCsv = useEffectEvent(() => routing?.csv?.toggle())

  const onFiles = (files: readonly File[]) => {
    setError(null)
    if (!routing || !files[0]) return select(files)

    const { path, csv } = routing
    const detected = detectInput(path, files[0])
    const sameTarget = (next: DetectedInput | undefined) =>
      next?.path === detected?.path && next?.csv === detected?.csv

    if (files.some((file) => !sameTarget(detectInput(path, file)))) {
      setError(
        id
          ? "Pilih file untuk satu jenis konversi saja."
          : "Choose files that use the same conversion. Split other formats into a separate batch.",
      )

      return
    }

    if (detected && detected.path !== path) {
      useSelection.setState({ pending: { ...detected, files } })
      void navigate({ to: detected.path })

      return
    }

    if (detected?.csv !== undefined && csv && csv.active !== detected.csv) {
      useSelection.setState({ pending: { ...detected, files } })
      csv.toggle()

      return
    }

    select(files)
  }

  // Consume a selection once when its route or form direction mounts. Keep
  // File objects out of browser history and run the destination's normal checks.
  // architecture: external synchronization
  useEffect(() => {
    if (!incoming || useSelection.getState().pending !== incoming) return

    if (incoming.csv !== undefined && csvActive !== undefined && csvActive !== incoming.csv) {
      toggleCsv()

      return
    }

    useSelection.setState({ pending: null })
    selectIncoming(incoming.files)
  }, [incoming, csvActive])

  return { onFiles, error }
}
