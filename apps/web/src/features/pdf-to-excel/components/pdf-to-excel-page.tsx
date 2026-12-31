import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"
import { FileSpreadsheetIcon, Loader2Icon, TablePropertiesIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import {
  describePdfOcrBatchProgress,
  PdfOcrOptions,
} from "@/features/pdf-tools/components/pdf-ocr-options"
import { PdfOcrProgressCard } from "@/features/pdf-tools/components/pdf-ocr-progress"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_PDF_BYTES,
  PdfOcrFormSchema,
  type PdfOcrFormValues,
  type PdfOcrProgress,
} from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { convertPdfToExcelBatch } from "../process"
import { usePdfToExcel } from "../use-pdf-to-excel"

export function PdfToExcelPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfToExcel()
  const form = useForm({
    defaultValues: {
      recognizeScannedPages: true,
      preferAccuracy: false,
    } as PdfOcrFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(PdfOcrFormSchema) },
    listeners: {
      onChange: () => {
        model.convert.reset()
        model.clearResult()
        model.setProgress(null)
      },
    },
    onSubmit: ({ value }) => {
      if (!model.file) return

      model.convert.mutate({
        file: model.file,
        ...value,
        onProgress: (progress) => model.setProgress(progress),
      })
    },
  })
  const values = useStore(form.store, (state) => state.values)
  const error = model.selectionError ?? model.convert.error?.message

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-to-excel" japanese="PDFをExcelに変換">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "PDF ke Excel" : "PDF to Excel"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah teks PDF atau halaman hasil pindai dengan OCR menjadi file Excel yang bisa diedit. Setiap halaman menjadi satu lembar kerja."
            : "Turn selectable PDF text or recognized scanned pages into an editable workbook. Each PDF page becomes a worksheet."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/pdf,.pdf"
        file={model.file}
        icon={FileSpreadsheetIcon}
        helperText={`PDF · ${id ? "maks." : "up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={(files, run) => convertPdfToExcelBatch(files, values, run)}
        describeBatchProgress={(progress, localeId) =>
          describePdfOcrBatchProgress(progress as PdfOcrProgress | null, localeId)
        }
      />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="recognizeScannedPages">
          {(recognizeField) => (
            <form.Field name="preferAccuracy">
              {(accuracyField) => (
                <PdfOcrOptions
                  idPrefix="pdf-to-excel"
                  recognizeScannedPages={recognizeField.state.value}
                  preferAccuracy={accuracyField.state.value}
                  disabled={model.convert.isPending}
                  onRecognizeChange={recognizeField.handleChange}
                  onAccuracyChange={accuracyField.handleChange}
                />
              )}
            </form.Field>
          )}
        </form.Field>
        <p className="text-sm text-muted-foreground">
          {id
            ? "Posisi teks menentukan kolom. Hasilnya paling baik untuk tabel sederhana. Halaman hasil pindai dibaca dengan OCR jika diaktifkan."
            : "Columns are inferred from text positions. This works best for simple tables; scanned pages use OCR when enabled."}
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
          >
            <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
          </p>
        )}
        {model.progress && <PdfOcrProgressCard progress={model.progress} />}
        {model.file && !model.result && (
          <Button
            type="submit"
            className="self-end"
            disabled={model.convert.isPending}
            aria-busy={model.convert.isPending}
          >
            {model.convert.isPending ? (
              <Loader2Icon aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : (
              <TablePropertiesIcon aria-hidden="true" />
            )}
            {id ? "Konversi ke Excel" : "Convert to Excel"}
          </Button>
        )}
      </form>
      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={`${model.result.pages} ${id ? "lembar kerja" : model.result.pages === 1 ? "worksheet" : "worksheets"}`}
        />
      )}
    </div>
  )
}
