import { FilesIcon, ImagesIcon } from "lucide-react"

import {
  BatchProgressCard,
  type BatchProgressRow,
  type BatchProgressRowState,
} from "@/features/tools/components/batch-progress-card"
import { useLocale } from "@/libs/stores/locale"

export function BatchProgress({
  files,
  settled,
  started,
  unit,
}: {
  readonly files: ReadonlyArray<{ readonly id: string; readonly name: string }>
  readonly settled: Readonly<Record<string, boolean>>
  readonly started?: Readonly<Record<string, boolean>> | undefined
  readonly unit: "images" | "files"
}) {
  const id = useLocale((state) => state.locale) === "id"
  const noun =
    unit === "images"
      ? id
        ? "gambar"
        : files.length === 1
          ? "image"
          : "images"
      : id
        ? "file"
        : files.length === 1
          ? "file"
          : "files"
  const done = files.filter((file) => settled[file.id] !== undefined).length
  const text = id
    ? `${done} dari ${files.length} ${noun} selesai`
    : `${done} of ${files.length} ${noun} done`
  const title = id ? `Memproses ${files.length} ${noun}` : `Processing ${files.length} ${noun}`
  const labels = id
    ? { done: "Selesai", failed: "Gagal", waiting: "Menunggu", working: "Memproses…" }
    : { done: "Done", failed: "Failed", waiting: "Waiting", working: "Working…" }
  const rows: ReadonlyArray<BatchProgressRow> = files.map((file) => {
    const state: BatchProgressRowState =
      settled[file.id] === true
        ? "done"
        : settled[file.id] === false
          ? "failed"
          : started?.[file.id]
            ? "active"
            : "pending"
    const status =
      state === "done"
        ? labels.done
        : state === "failed"
          ? labels.failed
          : state === "active"
            ? labels.working
            : labels.waiting

    return { id: file.id, name: file.name, state, status }
  })

  return (
    <>
      <output className="sr-only">{text}</output>
      <BatchProgressCard
        icon={unit === "images" ? ImagesIcon : FilesIcon}
        title={title}
        subtitle={text}
        progressText={text}
        progressLabel={id ? "Progres batch" : "Batch progress"}
        listLabel={
          unit === "images"
            ? id
              ? "Gambar yang dipilih"
              : "Selected images"
            : id
              ? "File yang dipilih"
              : "Selected files"
        }
        rows={rows}
        pending
      />
    </>
  )
}
