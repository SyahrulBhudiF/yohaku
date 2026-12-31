import type { LucideIcon } from "lucide-react"
import { XIcon } from "lucide-react"
import { useRef, type ReactNode } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Dropzone } from "@/components/dropzone"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  BatchProgressCard,
  type BatchProgressRow,
  type BatchProgressRowState,
} from "@/features/tools/components/batch-progress-card"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { acceptFor } from "@/features/tools/file-routing"
import { type FileRouting, useFileRouting } from "@/features/tools/use-file-routing"
import { MAX_BATCH_BYTES, MAX_BATCH_FILES } from "@/libs/schemas/file-batch"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { useFileBatch, type ConvertBatch } from "../use-file-batch"

export type BatchProgressDescription = {
  readonly label: string
  readonly fraction?: number | undefined
}

type FileDropzoneProps = (
  | { accept: string; routing?: never }
  | { routing: FileRouting; accept?: never }
) & {
  readonly file: File | null
  readonly icon: LucideIcon
  readonly helperText: string
  readonly onSelect: (file: File | undefined) => void
  readonly onRemove: () => void
  readonly convertBatch?: ConvertBatch
  readonly batchOptions?: ReactNode | ((pending: boolean) => ReactNode)
  readonly describeBatchProgress?: (
    progress: unknown,
    localeId: boolean,
  ) => BatchProgressDescription
  readonly compact?: boolean
  readonly disabled?: boolean
}

export function FileDropzone({
  accept,
  routing,
  file,
  icon: Icon,
  helperText,
  onSelect,
  onRemove,
  convertBatch,
  batchOptions,
  describeBatchProgress,
  compact = false,
  disabled = false,
}: FileDropzoneProps) {
  const batch = useFileBatch(convertBatch)
  const focusAfter = useRef<"selection" | "clear" | "success" | null>(null)
  const lang = useLocale((state) => state.locale)
  const id = lang === "id"
  const { error, isPending } = batch.mutation
  const { result: data, failures } = batch
  const { canceled } = batch
  const errorFailures = error && "failures" in error ? error.failures : undefined
  const settledCount = batch.settled.filter((status) => status !== undefined).length
  const progressText = id
    ? `${settledCount} dari ${batch.files.length} file selesai`
    : `${settledCount} of ${batch.files.length} files done`
  const retryLabel = id ? "Coba ulang file yang gagal" : "Retry failed files"
  const labels = id
    ? { done: "Selesai", failed: "Gagal", waiting: "Menunggu", working: "Memproses…" }
    : { done: "Done", failed: "Failed", waiting: "Waiting", working: "Working…" }
  const rows: ReadonlyArray<BatchProgressRow> = batch.files.map((selected, index) => {
    const state: BatchProgressRowState =
      batch.settled[index] === true
        ? "done"
        : batch.settled[index] === false
          ? "failed"
          : batch.started[index]
            ? "active"
            : "pending"
    const description =
      batch.progress[index] !== undefined && describeBatchProgress
        ? describeBatchProgress(batch.progress[index], id)
        : undefined
    const fraction = state === "active" ? description?.fraction : undefined
    const status =
      state === "done"
        ? labels.done
        : state === "failed"
          ? labels.failed
          : isPending
            ? state === "active"
              ? (description?.label ?? labels.working)
              : labels.waiting
            : formatBytes(selected.size)

    return { id: index, name: selected.name, state, fraction, status }
  })
  const failureList = (list: ReadonlyArray<{ index: number; name: string; message: string }>) => (
    <ul className="mt-2 text-sm" aria-label={id ? "File yang dilewati" : "Skipped files"}>
      {list.map(({ index, name, message }) => (
        <li key={index} className="break-words">
          {name}: <ProcessingErrorMessage>{message}</ProcessingErrorMessage>
        </li>
      ))}
    </ul>
  )
  const failedFiles = failures && failures.length > 0 && failureList(failures)
  const errorFiles = errorFailures && errorFailures.length > 0 && failureList(errorFailures)
  const completion = data
    ? id
      ? `${data.completed} dari ${batch.files.length} file berhasil dikonversi`
      : `${data.completed} of ${batch.files.length} files converted`
    : null
  const selectedCount = id
    ? `${batch.files.length} file dipilih`
    : `${batch.files.length} files selected`
  const options = typeof batchOptions === "function" ? batchOptions(isPending) : batchOptions
  const selection = useFileRouting(routing, (files) => {
    if (convertBatch && files.length > 1) {
      focusAfter.current = "selection"
      onRemove()
      batch.select(files)
    } else {
      onSelect(files[0])
    }
  })

  const focusOn = (state: typeof focusAfter.current, node: HTMLElement | null) => {
    if (node && focusAfter.current === state) {
      focusAfter.current = null
      node.focus()
    }
  }

  return (
    <div className="flex flex-col gap-3" lang={lang}>
      <output className="sr-only">
        {isPending ? progressText : (completion ?? (batch.files.length > 1 ? selectedCount : ""))}
      </output>
      {batch.files.length > 1 ? (
        <>
          <BatchProgressCard
            icon={Icon}
            title={selectedCount}
            subtitle={isPending ? progressText : undefined}
            progressText={progressText}
            progressLabel={id ? "Progres batch" : "Batch progress"}
            listLabel={id ? "File yang dipilih" : "Selected files"}
            rows={rows}
            pending={isPending}
            titleRef={(node) => focusOn("selection", node)}
          />
          {options && !data && <fieldset disabled={isPending}>{options}</fieldset>}
          {error && !canceled && (
            <div
              role="alert"
              className="whitespace-pre-line rounded-lg bg-error-container p-3 text-sm text-on-error-container"
            >
              {errorFiles || <ProcessingErrorMessage>{error.message}</ProcessingErrorMessage>}
            </div>
          )}
          {canceled && !isPending && (
            <output className="block text-sm text-muted-foreground">
              {id
                ? "Batch dibatalkan. File tetap dipilih."
                : "Batch canceled. Your files are still selected."}
            </output>
          )}
          {!isPending && data && batch.url && completion && (
            <div
              ref={(node) => {
                if (node && document.activeElement === document.body) focusOn("success", node)
              }}
              tabIndex={-1}
            >
              <ConversionResult {...data} url={batch.url} detail={completion}>
                {failedFiles}
              </ConversionResult>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={disabled || isPending}
              onClick={() => {
                focusAfter.current = "clear"
                batch.select([])
              }}
            >
              {id ? "Hapus pilihan" : "Clear files"}
            </Button>
            {isPending ? (
              <Button type="button" variant="secondary" onClick={batch.cancel}>
                {id ? "Batalkan" : "Cancel"}
              </Button>
            ) : (
              (!data || Boolean(failures?.length)) && (
                <Button
                  type="button"
                  onClick={() => {
                    focusAfter.current = "success"
                    batch.run()
                  }}
                >
                  {failures?.length ? retryLabel : id ? "Konversi ke ZIP" : "Convert to ZIP"}
                </Button>
              )
            )}
          </div>
        </>
      ) : file ? (
        <Card size="sm">
          <CardContent className="flex items-center gap-4 p-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
              <Icon aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{file.name}</span>
              <span className="text-sm text-muted-foreground">{formatBytes(file.size)}</span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={() => {
                focusAfter.current = "clear"
                onRemove()
              }}
              aria-label={id ? `Hapus ${file.name}` : `Remove ${file.name}`}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Dropzone
          buttonRef={(node) => focusOn("clear", node)}
          icon={Icon}
          accept={routing ? acceptFor(routing.path) : accept}
          compact={compact}
          disabled={disabled}
          multiple={Boolean(convertBatch)}
          label={
            convertBatch
              ? id
                ? "Seret file ke sini atau klik untuk memilih"
                : "Drop files here, or click to browse"
              : id
                ? "Seret satu file ke sini atau klik untuk memilih"
                : "Drop a file here, or click to browse"
          }
          hint={
            convertBatch
              ? id
                ? `${helperText} · maks. ${MAX_BATCH_FILES} file dengan ukuran total ${MAX_BATCH_BYTES / 1024 / 1024} MB`
                : `${helperText} · up to ${MAX_BATCH_FILES} files, ${MAX_BATCH_BYTES / 1024 / 1024} MB total`
              : helperText
          }
          onFiles={selection.onFiles}
        />
      )}
      {selection.error && (
        <p role="alert" className="text-sm text-error">
          {selection.error}
        </p>
      )}
    </div>
  )
}
