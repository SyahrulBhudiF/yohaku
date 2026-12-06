import { Loader2Icon } from "lucide-react"
import { useState } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { InlineError } from "@/features/tools/components/inline-error"
import { PasswordPrompt } from "@/features/pdf-tools/components/password-prompt"
import { PageGrid } from "@/features/pdf-tools/components/page-grid"
import { PdfDropzone } from "@/features/pdf-tools/components/pdf-dropzone"
import { PdfFileCard } from "@/features/pdf-tools/components/pdf-file-card"
import { usePdfFile } from "@/features/pdf-tools/use-pdf-file"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { usePdfReorganize } from "../use-pdf-reorganize"

export function PdfReorganizePage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfReorganize()
  const [error, setError] = useState<string | null>(null)
  const pdf = usePdfFile({
    setFile: model.setFile,
    reset: model.clear,
    invalidMessage: "Choose a PDF file.",
    onReset: () => setError(null),
  })
  const errorMessage = error ?? pdf.error ?? model.reorganize.error?.message ?? null

  const updatePages = (pages: Parameters<typeof model.setPages>[0]) => {
    model.reorganize.reset()
    setError(null)
    model.setPages(pages)
  }

  const rotatePage = (pageId: string) => {
    model.reorganize.reset()
    setError(null)
    model.rotatePage(pageId)
  }

  const removePage = (pageId: string) => {
    model.reorganize.reset()
    setError(null)
    model.removePage(pageId)
  }

  const handleReorganize = () => {
    if (!model.file) return
    model.reorganize.mutate({ file: model.file, pages: model.pages })
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <ToolPageHeader id="pdf-reorganize" japanese="PDFのページを整理">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Atur halaman PDF" : "Reorganize PDF pages"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Seret halaman untuk mengubah urutan, atau putar dan hapus halaman sesuai kebutuhan. Semua diproses di browser Anda."
            : "Drag pages to reorder them, rotate individual pages, or remove pages. Everything runs in your browser."}
        </p>
      </ToolPageHeader>

      {!model.file && !pdf.pending && (
        <PdfDropzone
          disabled={pdf.isReading}
          onFiles={(files) => void pdf.select(files)}
          hint={`${id ? "PDF · maks." : "PDF only · up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
          label={pdf.isReading ? (id ? "Membaca PDF…" : "Reading PDF…") : undefined}
        />
      )}

      {pdf.pending && (
        <PasswordPrompt
          name={pdf.pending.file.name}
          size={pdf.pending.file.size}
          message={pdf.pending.message}
          busy={pdf.isUnlocking}
          onUnlock={(password) => void pdf.unlock(password)}
          onRemove={pdf.remove}
        />
      )}

      {model.file && (
        <>
          <PdfFileCard file={model.file} onRemove={pdf.remove} />

          <PageGrid
            pages={model.pages}
            files={[model.file]}
            onReorder={updatePages}
            onRotate={rotatePage}
            onRemove={removePage}
            minPagesToKeep={1}
          />

          <p className="text-xs text-muted-foreground">
            {id
              ? "Gunakan pegangan pada kartu untuk menyeret halaman. Perubahan rotasi diterapkan saat PDF disimpan."
              : "Use the grip to drag pages. Rotation changes are saved when you reorganize the PDF."}
          </p>

          {errorMessage && (
            <InlineError>
              <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
            </InlineError>
          )}

          <Button
            className="self-end"
            disabled={model.reorganize.isPending || model.pages.length === 0}
            onClick={handleReorganize}
          >
            {model.reorganize.isPending ? <Loader2Icon className="animate-spin" /> : null}
            {model.reorganize.isPending
              ? id
                ? "Menyimpan halaman…"
                : "Saving pages…"
              : id
                ? "Simpan PDF"
                : "Save reorganized PDF"}
          </Button>

          {model.result && (
            <ConversionResult
              url={model.result.url}
              fileName={model.result.fileName}
              inputBytes={model.result.inputBytes}
              outputBytes={model.result.bytes}
              detail={`${model.result.pages} ${id ? "halaman" : model.result.pages === 1 ? "page" : "pages"}`}
            />
          )}
        </>
      )}

      {!model.file && !pdf.pending && errorMessage && (
        <InlineError>
          <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
        </InlineError>
      )}
    </div>
  )
}
