import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { DownloadIcon, FileSpreadsheetIcon, Loader2Icon, Trash2Icon, XIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { DownloadButton } from "@/features/tools/components/download-button"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { useIncomingFiles } from "@/features/tools/use-file-routing"
import {
  ExcelPdfFormSchema,
  MAX_EXCEL_BYTES,
  type ExcelOrientation,
  type ExcelPageSize,
  type ExcelPdfFormValues,
} from "@/libs/schemas/excel"
import { useLocale } from "@/libs/stores/locale"
import { localizeProcessingError } from "@/libs/utils/localize-processing-error"
import { formatBytes } from "@/libs/utils/format"
import { preloadXlsxPdf } from "@/libs/utils/xlsx-pdf"
import { processExcelToPdf, processExcelToPdfBatch } from "../process"
import { useExcelToPdfStore } from "../store"
import { isExcelFile } from "../validation"
import { ExcelDropzone } from "./excel-dropzone"
import { FileDropzone } from "./file-dropzone"

const PAGE_SIZE_LABEL: Record<ExcelPageSize, string> = {
  a4: "A4",
  letter: "Letter",
}

export function ExcelToPdfPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const orientationLabel: Record<ExcelOrientation, string> = {
    landscape: id ? "Mendatar" : "Landscape",
    portrait: id ? "Tegak" : "Portrait",
  }
  const { file, result, setFile, setResult, clearResult, reset } = useExcelToPdfStore()
  const incoming = useIncomingFiles("/excel/to-pdf")
  const convert = useMutation({
    mutationFn: processExcelToPdf,
    onSuccess: setResult,
  })
  const [error, setError] = useState<"format" | "size" | null>(null)
  const form = useForm({
    defaultValues: {
      pageSize: "a4",
      orientation: "landscape",
    } as ExcelPdfFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(ExcelPdfFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        convert.reset()
        setError(null)
      },
    },
    onSubmit: ({ value }) => {
      if (!file) {
        return
      }

      setError(null)
      convert.mutate({
        file,
        pageSize: value.pageSize,
        orientation: value.orientation,
      })
    },
  })
  const errorMessage =
    error === "format"
      ? id
        ? "Pilih file Excel .xlsx atau .xlsm."
        : "Choose an .xlsx or .xlsm workbook."
      : error === "size"
        ? id
          ? `Ukuran file Excel maksimal ${MAX_EXCEL_BYTES / 1024 / 1024} MB.`
          : `Workbooks can be at most ${MAX_EXCEL_BYTES / 1024 / 1024} MB.`
        : convert.error && localizeProcessingError(convert.error.message, locale)

  const handleFile = (next: File | undefined) => {
    if (!next) {
      return
    }

    convert.reset()
    setError(null)

    if (!isExcelFile(next)) {
      setError("format")

      return
    }

    if (next.size > MAX_EXCEL_BYTES) {
      setError("size")

      return
    }

    void preloadXlsxPdf().catch(() => null)
    setFile(next)
  }

  const handleRemove = () => {
    convert.reset()
    setError(null)
    reset()
  }

  const handleReset = () => {
    convert.reset()
    setError(null)
    form.reset()
    reset()
  }

  const options = (
    <div className="grid gap-6 sm:grid-cols-2">
      <form.Field name="pageSize">
        {(field) => (
          <div className="flex flex-col gap-2">
            <label htmlFor="excel-pdf-page-size" className="text-sm font-medium">
              {id ? "Ukuran halaman" : "Page size"}
            </label>
            <Select
              value={field.state.value}
              onValueChange={(value) => value !== null && field.handleChange(value)}
            >
              <SelectTrigger id="excel-pdf-page-size" className="w-full">
                <SelectValue>{PAGE_SIZE_LABEL[field.state.value]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a4">A4</SelectItem>
                <SelectItem value="letter">Letter</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </form.Field>
      <form.Field name="orientation">
        {(field) => (
          <div className="flex flex-col gap-2">
            <label htmlFor="excel-pdf-orientation" className="text-sm font-medium">
              {id ? "Orientasi" : "Orientation"}
            </label>
            <Select
              value={field.state.value}
              onValueChange={(value) => value !== null && field.handleChange(value)}
            >
              <SelectTrigger id="excel-pdf-orientation" className="w-full">
                <SelectValue>{orientationLabel[field.state.value]}</SelectValue>
              </SelectTrigger>
              <SelectContent lang={locale}>
                <SelectItem value="landscape">{orientationLabel.landscape}</SelectItem>
                <SelectItem value="portrait">{orientationLabel.portrait}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </form.Field>
    </div>
  )

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="excel-to-pdf" japanese="ExcelからPDFへ">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Excel ke PDF" : "Excel to PDF"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah setiap lembar Excel menjadi tabel PDF yang siap dicetak. Baris pertama menjadi judul kolom dan diulang di setiap halaman. Semua diproses di browser Anda."
            : "Turn every sheet into a clean, printable PDF table. The first row becomes the header and repeats on each page. Everything runs in your browser."}
        </p>
      </ToolPageHeader>

      {file === null || incoming ? (
        <FileDropzone
          routing={{ path: "/excel/to-pdf" }}
          file={null}
          icon={FileSpreadsheetIcon}
          disabled={convert.isPending}
          onSelect={handleFile}
          onRemove={handleRemove}
          helperText={
            id
              ? `XLSX atau XLSM hingga ${MAX_EXCEL_BYTES / 1024 / 1024} MB · DOCX dan PPTX terdeteksi otomatis`
              : `XLSX or XLSM up to ${MAX_EXCEL_BYTES / 1024 / 1024} MB · DOCX and PPTX detected automatically`
          }
          convertBatch={(files, run) => processExcelToPdfBatch(files, form.state.values, run)}
          batchOptions={options}
        />
      ) : (
        <ExcelDropzone
          compact
          disabled={convert.isPending}
          onFiles={(files) => handleFile(files[0])}
          label={id ? "Ganti file Excel" : "Replace workbook"}
          hint={
            id ? "Seret file .xlsx atau .xlsm lain ke sini" : "Drop another .xlsx or .xlsm file"
          }
        />
      )}

      {errorMessage && file === null && (
        <p
          lang={locale}
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {errorMessage}
        </p>
      )}

      {file && (
        <Card>
          <CardHeader>
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                <FileSpreadsheetIcon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate text-base">{file.name}</CardTitle>
                <CardDescription>{formatBytes(file.size)}</CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleRemove}
                disabled={convert.isPending}
                aria-label={id ? `Hapus ${file.name}` : `Remove ${file.name}`}
                className="shrink-0 text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
              >
                <XIcon />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <form
              id="excel-to-pdf-form"
              className="flex flex-col gap-6"
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              {options}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <FileSpreadsheetIcon className="size-4" />
                <span className="font-medium">{id ? "Semua lembar" : "All sheets"}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {id ? "Judul kolom diulang di setiap halaman" : "First row repeats as the header"}
                </span>
              </div>
            </form>

            {errorMessage && (
              <p
                lang={locale}
                role="alert"
                className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
              >
                {errorMessage}
              </p>
            )}

            {result && (
              <Card size="sm" className="bg-tertiary-container text-on-tertiary-container">
                <CardHeader>
                  <CardTitle className="text-base">
                    {id ? "PDF siap diunduh" : "PDF ready"}
                  </CardTitle>
                  <CardDescription className="text-on-tertiary-container/80">
                    {formatBytes(result.inputBytes)} → {formatBytes(result.bytes)}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DownloadButton
                    url={result.url}
                    fileName={result.fileName}
                    label={`${id ? "Unduh" : "Download"} ${result.fileName}`}
                    className="self-start"
                  >
                    <DownloadIcon /> {id ? "Unduh" : "Download"} {result.fileName}
                  </DownloadButton>
                </CardContent>
              </Card>
            )}
          </CardContent>
        </Card>
      )}

      {file && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={handleReset} disabled={convert.isPending}>
            <Trash2Icon /> {id ? "Bersihkan" : "Clear"}
          </Button>
          <Button
            type="button"
            onClick={() => void form.handleSubmit()}
            disabled={convert.isPending}
          >
            {convert.isPending && <Loader2Icon className="animate-spin" />}
            {convert.isPending
              ? id
                ? "Mengonversi…"
                : "Converting…"
              : id
                ? "Konversi ke PDF"
                : "Convert to PDF"}
          </Button>
        </div>
      )}
    </div>
  )
}
