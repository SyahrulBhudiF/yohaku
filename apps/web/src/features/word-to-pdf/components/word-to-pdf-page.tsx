import { FileDownIcon, FileType2Icon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_DOCX_BYTES } from "@/libs/schemas/document"
import { useLocale } from "@/libs/stores/locale"
import { convertWordToPdfBatch } from "../process"
import { useWordToPdf } from "../use-word-to-pdf"

export function WordToPdfPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const model = useWordToPdf()
  const error = model.selectionError ?? model.convert.error?.message

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="word-to-pdf" japanese="WordをPDFに変換">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Word ke PDF" : "Word to PDF"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah dokumen Word menjadi PDF langsung di browser. File Anda tidak diunggah."
            : "Render a Word document to PDF locally in your browser. Your file is never uploaded."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        routing={{ path: "/word/to-pdf" }}
        file={model.file}
        icon={FileType2Icon}
        helperText={
          id
            ? `DOCX hingga ${MAX_DOCX_BYTES / 1024 / 1024} MB · XLSX, XLSM, dan PPTX terdeteksi otomatis`
            : `DOCX up to ${MAX_DOCX_BYTES / 1024 / 1024} MB · XLSX, XLSM and PPTX detected automatically`
        }
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={convertWordToPdfBatch}
      />
      <p className="text-sm text-muted-foreground">
        {id
          ? "Dokumen DOCX diproses di latar belakang. Dokumen yang sangat besar bisa memerlukan waktu lebih lama."
          : "DOCX rendering runs in a background worker. Very large documents may take longer to finish."}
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
          <FileDownIcon />
          {model.convert.isPending
            ? id
              ? "Membuat PDF…"
              : "Rendering PDF…"
            : id
              ? "Konversi ke PDF"
              : "Convert to PDF"}
        </Button>
      )}
      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
        />
      )}
    </div>
  )
}
