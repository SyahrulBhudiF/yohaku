import { Progress } from "@/components/ui/progress"
import { useLocale } from "@/libs/stores/locale"

export function BatchProgress({
  files,
  settled,
  unit,
}: {
  readonly files: ReadonlyArray<{ readonly id: string; readonly name: string }>
  readonly settled: Readonly<Record<string, boolean>>
  readonly unit: "images" | "files"
}) {
  const id = useLocale((state) => state.locale) === "id"
  const done = files.filter((file) => settled[file.id] !== undefined).length
  const noun = unit === "images" ? (id ? "gambar" : "images") : id ? "file" : "files"
  const text = id
    ? `${done} dari ${files.length} ${noun} selesai diproses`
    : `${done} of ${files.length} ${noun} processed`
  const labels = id
    ? { done: "Berhasil", failed: "Gagal", waiting: "Belum selesai" }
    : { done: "Succeeded", failed: "Failed", waiting: "Not finished" }

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-3">
      <output className="sr-only">{text}</output>
      <Progress
        className="text-sm text-muted-foreground"
        value={done}
        max={files.length}
        aria-label={id ? "Progres batch" : "Batch progress"}
        getAriaValueText={() => text}
      >
        {text}
      </Progress>
      <ul className="flex max-h-40 flex-col gap-1 overflow-auto text-sm text-muted-foreground">
        {files.map((file) => (
          <li key={file.id} className="flex justify-between gap-2">
            <span className="min-w-0 break-all">{file.name}</span>
            <span className="shrink-0">
              {settled[file.id] === true
                ? labels.done
                : settled[file.id] === false
                  ? labels.failed
                  : labels.waiting}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
