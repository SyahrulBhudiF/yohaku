import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { ArrowLeftRightIcon, BracesIcon, FileSpreadsheetIcon } from "lucide-react"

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
import { useJsonCsv } from "../use-json-csv"

const MODE_LABEL: Record<JsonCsvMode, string> = {
  "json-to-csv": "JSON to CSV",
  "csv-to-json": "CSV to JSON",
}

const MODE_ACCEPT: Record<JsonCsvMode, string> = {
  "json-to-csv": ".json,application/json",
  "csv-to-json": ".csv,text/csv",
}

export function JsonCsvPage() {
  const form = useForm({
    defaultValues: { mode: "json-to-csv" } as JsonCsvFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(JsonCsvFormSchema) },
    onSubmit: ({ value }) => {
      if (!model.file) return

      model.convert.mutate({ file: model.file, mode: value.mode })
    },
  })
  const model = useJsonCsv(form.state.values.mode)
  const mode = form.state.values.mode
  const error = model.selectionError ?? model.convert.error?.message ?? null
  const pending = model.convert.isPending
  const FileIcon = mode === "json-to-csv" ? BracesIcon : FileSpreadsheetIcon

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="json-csv" japanese="JSONとCSVの変換">
        <h1 className="text-3xl font-normal tracking-tight">JSON ↔ CSV</h1>
        <p className="text-muted-foreground">
          Convert a JSON array of objects into CSV, or turn a CSV table into a JSON array.
          Everything stays in your browser.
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
                Direction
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
                    {MODE_LABEL[value]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </form.Field>

        <FileDropzone
          accept={MODE_ACCEPT[mode]}
          file={model.file}
          icon={FileIcon}
          helperText={`${mode === "json-to-csv" ? "JSON" : "CSV"} only · up to ${MAX_JSON_CSV_BYTES / 1024 / 1024} MB`}
          onSelect={model.selectFile}
          onRemove={model.clear}
        />

        <p className="text-sm text-muted-foreground">
          {mode === "json-to-csv"
            ? "The JSON must be an array of objects. Keys become the header; nested values are stored as JSON strings."
            : "The first CSV row becomes the header. Values are emitted as strings, with quoted commas and newlines preserved."}
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
          >
            {error}
          </p>
        )}

        {model.file && !model.result && (
          <Button type="submit" className="self-end" disabled={pending} aria-busy={pending}>
            <ArrowLeftRightIcon />
            {pending ? "Converting…" : "Convert"}
          </Button>
        )}
      </form>

      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={`${model.result.rows} ${model.result.rows === 1 ? "row" : "rows"} · ${model.result.columns} ${model.result.columns === 1 ? "column" : "columns"}`}
        />
      )}
    </main>
  )
}
