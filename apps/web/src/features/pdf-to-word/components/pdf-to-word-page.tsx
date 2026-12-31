import { useForm, useStore } from "@tanstack/react-form"
import { Schema } from "effect"
import { DownloadIcon, FileTextIcon, Loader2Icon } from "lucide-react"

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
import { convertPdfToWordBatch } from "../process"
import { usePdfToWord } from "../use-pdf-to-word"

export function PdfToWordPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfToWord()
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
      <ToolPageHeader id="pdf-to-word" japanese="PDFをWordに変換">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "PDF ke Word" : "PDF to Word"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ambil teks yang bisa diseleksi atau halaman hasil pindai dengan OCR menjadi dokumen Word yang bisa diedit. File tetap di browser Anda."
            : "Extract selectable text or recognized scanned pages into an editable Word document. Files stay in your browser."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/pdf,.pdf"
        file={model.file}
        icon={FileTextIcon}
        helperText={`PDF · ${id ? "maks." : "up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={(files, run) => convertPdfToWordBatch(files, values, run)}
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
                  idPrefix="pdf-to-word"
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
            ? "Teks dan urutan baca umumnya tetap sama. Tata letak yang rumit bisa berubah. Halaman hasil pindai dibaca dengan OCR jika diaktifkan."
            : "Text and approximate reading order are preserved; complex layouts may shift. Scanned pages use OCR when enabled."}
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
              <DownloadIcon aria-hidden="true" />
            )}
            {id ? "Konversi ke Word" : "Convert to Word"}
          </Button>
        )}
      </form>
      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={`${model.result.pages} ${id ? "halaman" : model.result.pages === 1 ? "page" : "pages"}`}
        />
      )}
    </div>
  )
}
