import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"
import { FileSpreadsheetIcon, TablePropertiesIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  CSV_EXCEL_MODES,
  CsvExcelFormSchema,
  MAX_CSV_EXCEL_BYTES,
  type CsvExcelFormValues,
  type CsvExcelMode,
} from "@/libs/schemas/csv-excel"
import { useLocale } from "@/libs/stores/locale"
import { convertCsvExcelBatch } from "../process"
import { useCsvExcel } from "../use-csv-excel"

export function CsvExcelPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const modeLabel: Record<CsvExcelMode, string> = {
    "csv-to-excel": id ? "CSV ke Excel" : "CSV to Excel",
    "excel-to-csv": id ? "Excel ke CSV" : "Excel to CSV",
  }
  const form = useForm({
    defaultValues: { mode: "csv-to-excel", sheet: "" } as CsvExcelFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(CsvExcelFormSchema) },
    onSubmit: ({ value }) => {
      if (!model.file) return

      model.convert.mutate({
        file: model.file,
        mode: value.mode,
        ...(value.sheet ? { sheet: value.sheet } : {}),
      })
    },
  })
  const mode = useStore(form.store, (state) => state.values.mode)
  const model = useCsvExcel(mode)
  const error = model.selectionError ?? model.convert.error?.message

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="csv-excel" japanese="CSVとExcelの変換">
        <h1 className="text-3xl font-normal tracking-tight">CSV ↔ Excel</h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah file CSV menjadi Excel atau ekspor lembar kerja sebagai CSV. Jika Anda mengekspor beberapa file sekaligus, hanya lembar pertama dari tiap file Excel yang dipakai. File tetap di browser Anda."
            : "Convert CSV files to Excel, or export worksheets as CSV. Batch export uses the first worksheet in each workbook. Files stay in your browser."}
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
              <label htmlFor="csv-excel-mode" className="text-sm font-medium">
                {id ? "Arah konversi" : "Direction"}
              </label>
              <select
                id="csv-excel-mode"
                value={field.state.value}
                onChange={(event) => {
                  field.handleChange(event.target.value as CsvExcelMode)
                  form.setFieldValue("sheet", "")
                  model.clear()
                }}
                className="h-12 rounded-xl border border-outline-variant bg-surface px-4 text-sm"
              >
                {CSV_EXCEL_MODES.map((value) => (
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
            path: "/csv-excel",
            csv: {
              active: mode === "csv-to-excel",
              toggle: () =>
                form.setFieldValue(
                  "mode",
                  mode === "csv-to-excel" ? "excel-to-csv" : "csv-to-excel",
                ),
            },
          }}
          file={model.file}
          icon={FileSpreadsheetIcon}
          helperText={
            id
              ? `Deteksi otomatis CSV, XLSX, XLS, atau JSON · maksimal ${MAX_CSV_EXCEL_BYTES / 1024 / 1024} MB`
              : `Auto-detect CSV, XLSX, XLS or JSON · up to ${MAX_CSV_EXCEL_BYTES / 1024 / 1024} MB`
          }
          onSelect={(file) => {
            model.selectFile(file)
            form.setFieldValue("sheet", "")
          }}
          onRemove={model.clear}
          convertBatch={(files, run) => convertCsvExcelBatch(files, mode, run)}
        />

        {mode === "excel-to-csv" && model.file && (
          <form.Field name="sheet">
            {(field) => (
              <div className="flex flex-col gap-2">
                <label htmlFor="csv-excel-sheet" className="text-sm font-medium">
                  {id ? "Lembar kerja" : "Worksheet"}
                </label>
                <select
                  id="csv-excel-sheet"
                  aria-describedby={model.sheetsError ? "csv-excel-sheet-error" : undefined}
                  value={field.state.value}
                  disabled={model.sheetsPending}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                    model.convert.reset()
                    model.clearResult()
                  }}
                  className="h-12 rounded-xl border border-outline-variant bg-surface px-4 text-sm disabled:opacity-50"
                >
                  <option value="">
                    {id ? "Lembar pertama (bawaan)" : "First sheet (default)"}
                  </option>
                  {model.sheets.map((sheet) => (
                    <option key={sheet} value={sheet}>
                      {sheet}
                    </option>
                  ))}
                </select>
                {model.sheetsPending && (
                  <output className="text-xs text-muted-foreground">
                    {id ? "Membaca lembar kerja…" : "Reading worksheets…"}
                  </output>
                )}
                {model.sheetsError && (
                  <p id="csv-excel-sheet-error" role="alert" className="text-sm text-error">
                    <ProcessingErrorMessage>{model.sheetsError}</ProcessingErrorMessage>
                  </p>
                )}
              </div>
            )}
          </form.Field>
        )}

        <p className="text-sm text-muted-foreground">
          {mode === "csv-to-excel"
            ? id
              ? "Baris pertama CSV menjadi judul kolom. File Excel dibuat langsung di browser."
              : "The first CSV row is used as the header row. The workbook is created locally."
            : id
              ? "Lembar yang dipilih diekspor sebagai CSV UTF-8 dengan BOM agar Excel membacanya dengan benar."
              : "The selected worksheet is exported as UTF-8 CSV with a BOM so Excel opens it correctly."}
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
          <Button
            type="submit"
            className="self-end"
            disabled={model.convert.isPending}
            aria-busy={model.convert.isPending}
          >
            <TablePropertiesIcon />
            {model.convert.isPending
              ? id
                ? "Mengonversi…"
                : "Converting…"
              : id
                ? "Konversi"
                : "Convert"}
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
            model.result.sheet
              ? `${id ? "lembar kerja" : "worksheet"} ${model.result.sheet}`
              : `${model.result.sheets.length} ${id ? "lembar kerja" : model.result.sheets.length === 1 ? "worksheet" : "worksheets"}`
          }
        />
      )}
    </div>
  )
}
