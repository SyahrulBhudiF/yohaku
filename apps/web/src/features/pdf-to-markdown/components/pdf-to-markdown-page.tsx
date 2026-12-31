import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { DownloadIcon, FileTextIcon, Loader2Icon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { PdfOcrOptions } from "@/features/pdf-tools/components/pdf-ocr-options"
import { PdfOcrProgressCard } from "@/features/pdf-tools/components/pdf-ocr-progress"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_PDF_BYTES,
  PdfToMarkdownFormSchema,
  type PdfToMarkdownFormValues,
} from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { usePdfToMarkdown } from "../use-pdf-to-markdown"

export function PdfToMarkdownPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfToMarkdown()
  const error = model.selectionError ?? model.convert.error?.message
  const form = useForm({
    defaultValues: {
      recognizeScannedPages: true,
      preferAccuracy: false,
    } as PdfToMarkdownFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(PdfToMarkdownFormSchema) },
    listeners: {
      onChange: () => {
        model.convert.reset()
        model.clearResult()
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

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-to-markdown" japanese="PDFからMarkdownへ">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "PDF ke Markdown" : "PDF to Markdown"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah teks PDF dan halaman hasil pindai menjadi Markdown dengan pemisah halaman."
            : "Convert selectable PDF text and scanned pages into Markdown with page breaks."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/pdf,.pdf"
        file={model.file}
        icon={FileTextIcon}
        helperText={`${id ? "PDF · maks." : "PDF only · up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
        onSelect={model.selectFile}
        onRemove={model.clear}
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
                  idPrefix="pdf-to-markdown"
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
            ? "Susunan kolom dan format yang rumit bisa berubah. File diproses di perangkat Anda dan tidak diunggah."
            : "Complex columns and visual formatting may not keep their original layout. Files are processed locally and never uploaded."}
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
            {id ? "Konversi ke Markdown" : "Convert to Markdown"}
          </Button>
        )}
      </form>
      {model.result && (
        <>
          <ConversionResult {...model.result} />
          {model.result.text && (
            <pre className="max-h-96 overflow-auto rounded-xl border border-outline-variant bg-surface-container-low p-4 text-sm text-on-surface">
              {model.result.text}
            </pre>
          )}
        </>
      )}
    </div>
  )
}
