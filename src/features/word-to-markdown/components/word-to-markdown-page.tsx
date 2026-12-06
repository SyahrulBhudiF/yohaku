import { DownloadIcon, FileType2Icon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_DOCX_BYTES } from "@/libs/schemas/document"
import { useLocale } from "@/libs/stores/locale"
import { convertWordToMarkdownBatch } from "../process"
import { useWordToMarkdown } from "../use-word-to-markdown"

export function WordToMarkdownPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const model = useWordToMarkdown()
  const error = model.selectionError ?? model.convert.error?.message

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="word-to-markdown" japanese="WordからMarkdownへ">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Word ke Markdown" : "Word to Markdown"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah teks, judul, daftar, dan tabel dari DOCX menjadi Markdown langsung di browser."
            : "Extract text, headings, lists and tables from a DOCX file into Markdown locally."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
        file={model.file}
        icon={FileType2Icon}
        helperText={
          id
            ? `Khusus DOCX · maksimal ${MAX_DOCX_BYTES / 1024 / 1024} MB`
            : `DOCX only · up to ${MAX_DOCX_BYTES / 1024 / 1024} MB`
        }
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={convertWordToMarkdownBatch}
      />
      <p className="text-sm text-muted-foreground">
        {id
          ? "Format teks, tingkat judul, daftar, dan tabel sederhana ikut dikonversi. Gambar, tata letak halaman, dan format visual lainnya tidak dipertahankan. File .doc lama tidak didukung."
          : "Text formatting, heading levels, lists, and simple tables are converted. Images, page layout, and other visual formatting are not preserved. Legacy .doc files are not supported."}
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
          className="self-end"
          disabled={model.convert.isPending}
          onClick={() => model.convert.mutate(model.file!)}
          aria-busy={model.convert.isPending}
        >
          <DownloadIcon />
          {model.convert.isPending
            ? id
              ? "Mengekstrak teks…"
              : "Extracting text…"
            : id
              ? "Konversi ke Markdown"
              : "Convert to Markdown"}
        </Button>
      )}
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
