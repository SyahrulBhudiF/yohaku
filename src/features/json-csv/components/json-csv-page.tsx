import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"
import { ArrowLeftRightIcon, BracesIcon, FileSpreadsheetIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  JSON_CSV_MODES,
  JsonCsvFormSchema,
  MAX_JSON_CSV_BYTES,
  type JsonCsvFormValues,
  type JsonCsvMode,
} from "@/libs/schemas/json-csv"
import { useLocale } from "@/libs/stores/locale"
import { convertJsonCsvBatch } from "../process"
import { useJsonCsv } from "../use-json-csv"

export function JsonCsvPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const modeLabel: Record<JsonCsvMode, string> = {
    "json-to-csv": id ? "JSON ke CSV" : "JSON to CSV",
    "csv-to-json": id ? "CSV ke JSON" : "CSV to JSON",
  }
  const form = useForm({
    defaultValues: { mode: "json-to-csv" } as JsonCsvFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(JsonCsvFormSchema) },
    onSubmit: ({ value }) => {
      if (!model.file) return

      model.convert.mutate({ file: model.file, mode: value.mode })
    },
  })
  const mode = useStore(form.store, (state) => state.values.mode)
  const model = useJsonCsv(mode)
  const error = model.selectionError ?? model.convert.error?.message ?? null
  const pending = model.convert.isPending
  const FileIcon = mode === "json-to-csv" ? BracesIcon : FileSpreadsheetIcon

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="json-csv" japanese="JSONとCSVの変換">
        <h1 className="text-3xl font-normal tracking-tight">JSON ↔ CSV</h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah larik objek JSON menjadi CSV, atau ubah tabel CSV menjadi larik JSON. Semua diproses di browser Anda."
            : "Convert a JSON array of objects into CSV, or turn a CSV table into a JSON array. Everything stays in your browser."}
        </p>
      </ToolPageHeader>

      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="mode">
          {(field) => (
            <div className="flex flex-col gap-2">
              <label htmlFor="json-csv-mode" className="text-sm font-medium">
                {id ? "Arah konversi" : "Direction"}
              </label>
              <select
                id="json-csv-mode"
                value={field.state.value}
                onChange={(event) => {
                  field.handleChange(event.target.value as JsonCsvMode)
                  model.clear()
                }}
                className="h-12 rounded-xl border border-outline-variant bg-surface px-4 text-sm"
              >
                {JSON_CSV_MODES.map((value) => (
                  <option key={value} value={value}>
                    {modeLabel[value]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form.Field>

        <FileDropzone
          key={mode}
          routing={{
            path: "/json-csv",
            csv: {
              active: mode === "csv-to-json",
              toggle: () =>
                form.setFieldValue("mode", mode === "csv-to-json" ? "json-to-csv" : "csv-to-json"),
            },
          }}
          file={model.file}
          icon={FileIcon}
          helperText={
            id
              ? `Deteksi otomatis CSV, XLSX, XLS, atau JSON · maksimal ${MAX_JSON_CSV_BYTES / 1024 / 1024} MB`
              : `Auto-detect CSV, XLSX, XLS or JSON · up to ${MAX_JSON_CSV_BYTES / 1024 / 1024} MB`
          }
          onSelect={model.selectFile}
          onRemove={model.clear}
          convertBatch={(files, run) => convertJsonCsvBatch(files, mode, run)}
        />

        <p className="text-sm text-muted-foreground">
          {mode === "json-to-csv"
            ? id
              ? "JSON harus berupa larik objek. Nama kunci menjadi judul kolom. Nilai bertingkat disimpan sebagai teks JSON."
              : "The JSON must be an array of objects. Keys become the header; nested values are stored as JSON strings."
            : id
              ? "Baris pertama CSV menjadi judul kolom. Semua nilai diubah menjadi teks. Koma dan baris baru di dalam tanda kutip tetap dipertahankan."
              : "The first CSV row becomes the header. Values are emitted as strings, with quoted commas and newlines preserved."}
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
          >
            <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
          </p>
        )}

        {model.file && !model.result && (
          <Button type="submit" className="self-end" disabled={pending} aria-busy={pending}>
            <ArrowLeftRightIcon />
            {pending ? (id ? "Mengonversi…" : "Converting…") : id ? "Konversi" : "Convert"}
          </Button>
        )}
      </form>

      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={
            id
              ? `${model.result.rows} baris · ${model.result.columns} kolom`
              : `${model.result.rows} ${model.result.rows === 1 ? "row" : "rows"} · ${model.result.columns} ${model.result.columns === 1 ? "column" : "columns"}`
          }
        />
      )}
    </div>
  )
}
