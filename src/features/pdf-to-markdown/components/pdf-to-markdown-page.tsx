import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { DownloadIcon, FileTextIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_PDF_BYTES,
  MAX_PDF_OCR_PAGES,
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
  const pendingLabel =
    model.progress?.phase === "loading-model"
      ? id
        ? "Memuat model OCR…"
        : "Loading OCR model…"
      : model.progress?.phase === "scanning"
        ? id
          ? `Memeriksa halaman ${model.progress.pageNumber} dari ${model.progress.pageCount}…`
          : `Checking PDF page ${model.progress.pageNumber} of ${model.progress.pageCount}…`
        : model.progress?.phase === "recognizing"
          ? id
            ? `Membaca halaman hasil pindai ${model.progress.pageNumber}${model.progress.pageEndNumber ? `–${model.progress.pageEndNumber}` : ""} dari ${model.progress.pageCount}…`
            : `Reading scanned ${model.progress.pageEndNumber ? "pages" : "page"} ${model.progress.pageNumber}${model.progress.pageEndNumber ? `–${model.progress.pageEndNumber}` : ""} of ${model.progress.pageCount}…`
          : model.progress?.phase === "rendering"
            ? id
              ? `Menyiapkan halaman hasil pindai ${model.progress.pageNumber}${model.progress.pageEndNumber ? `–${model.progress.pageEndNumber}` : ""} dari ${model.progress.pageCount}…`
              : `Rendering scanned ${model.progress.pageEndNumber ? "pages" : "page"} ${model.progress.pageNumber}${model.progress.pageEndNumber ? `–${model.progress.pageEndNumber}` : ""} of ${model.progress.pageCount}…`
            : id
              ? "Membaca PDF…"
              : "Reading PDF…"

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
          {(field) => (
            <label
              htmlFor="pdf-to-markdown-ocr"
              className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
            >
              <input
                id="pdf-to-markdown-ocr"
                type="checkbox"
                aria-labelledby="pdf-to-markdown-ocr-label"
                aria-describedby="pdf-to-markdown-ocr-hint"
                checked={field.state.value}
                onChange={(event) => field.handleChange(event.target.checked)}
                disabled={model.convert.isPending}
                className="mt-1 size-4 accent-primary"
              />
              <span className="flex flex-col gap-1">
                <span id="pdf-to-markdown-ocr-label" className="text-sm font-medium">
                  {id ? "Baca teks hasil pindai dengan OCR" : "Recognize scanned pages with OCR"}
                </span>
                <span id="pdf-to-markdown-ocr-hint" className="text-sm text-muted-foreground">
                  {id
                    ? `Browser mengunduh data OCR saat pertama digunakan. PDF tetap di browser ini. Maksimal ${MAX_PDF_OCR_PAGES} halaman hasil pindai per file.`
                    : `First use downloads recognition data; your PDF stays in this browser. Up to ${MAX_PDF_OCR_PAGES} scanned pages per file.`}
                </span>
              </span>
            </label>
          )}
        </form.Field>
        <form.Field name="preferAccuracy">
          {(field) => (
            <label
              htmlFor="pdf-to-markdown-accuracy"
              className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
            >
              <input
                id="pdf-to-markdown-accuracy"
                type="checkbox"
                aria-labelledby="pdf-to-markdown-accuracy-label"
                aria-describedby="pdf-to-markdown-accuracy-hint"
                checked={field.state.value}
                onChange={(event) => field.handleChange(event.target.checked)}
                disabled={model.convert.isPending}
                className="mt-1 size-4 accent-primary"
              />
              <span className="flex flex-col gap-1">
                <span id="pdf-to-markdown-accuracy-label" className="text-sm font-medium">
                  {id ? "Utamakan akurasi OCR" : "Prefer higher accuracy"}
                </span>
                <span id="pdf-to-markdown-accuracy-hint" className="text-sm text-muted-foreground">
                  {id
                    ? "Unduhan awal lebih besar dan pemrosesan bisa lebih lama. Disarankan untuk teks Jepang, hasil pindai yang pudar, atau halaman padat teks."
                    : "Uses a larger first download and can take longer. Recommended for Japanese text, faint scans, and dense pages."}
                </span>
              </span>
            </label>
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
        {model.progress && (
          <output aria-live="polite" className="text-sm text-muted-foreground">
            {pendingLabel}
          </output>
        )}
        {model.file && !model.result && (
          <Button
            type="submit"
            className="self-end"
            disabled={model.convert.isPending}
            aria-busy={model.convert.isPending}
          >
            <DownloadIcon />
            {model.convert.isPending
              ? pendingLabel
              : id
                ? "Konversi ke Markdown"
                : "Convert to Markdown"}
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
