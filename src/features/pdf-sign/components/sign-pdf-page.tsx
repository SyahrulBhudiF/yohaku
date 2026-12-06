import { FileSignatureIcon, XIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PdfDropzone } from "@/features/pdf-tools/components/pdf-dropzone"
import { PageThumbnail } from "@/features/pdf-tools/components/page-thumbnail"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { useSignPdf } from "../use-sign-pdf"
import { PdfSignPreview } from "./pdf-sign-preview"
import { SignaturePanel } from "./signature-panel"

export function SignPdfPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = useSignPdf()
  const { file, result } = model

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <ToolPageHeader id="pdf-sign" japanese="PDFに署名">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Tanda tangani PDF" : "Sign PDF"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Gambar atau unggah tanda tangan, lalu letakkan pada PDF langsung di browser Anda."
            : "Draw or upload a signature, then place it on the PDF in your browser."}
        </p>
      </ToolPageHeader>
      {!file && (
        <PdfDropzone
          disabled={model.open.isPending}
          onFiles={(files) => {
            if (files[0]) model.open.mutate(files[0])
          }}
          label={model.open.isPending ? (id ? "Membaca PDF…" : "Reading PDF…") : undefined}
        />
      )}
      {model.error && (
        <p role="alert" className="rounded-md bg-error-container p-3 text-on-error-container">
          <ProcessingErrorMessage>{model.error}</ProcessingErrorMessage>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {id
          ? "Tanda tangan visual, bukan tanda tangan kriptografis. Ekspor dapat membatalkan tanda tangan digital yang ada. PDF terenkripsi tidak didukung."
          : "Visual signatures only, not cryptographic signatures. Export may invalidate existing digital signatures; encrypted PDFs are unsupported."}
      </p>
      {file && (
        <>
          <Card size="sm">
            <CardContent className="flex items-center gap-4 p-3">
              <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-outline-variant">
                <PageThumbnail
                  fileId={file.id}
                  file={file.file}
                  pageNumber={1}
                  password={file.password}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">{file.name}</span>
                <span className="text-sm text-muted-foreground">
                  {file.pageCount} {id ? "halaman" : file.pageCount === 1 ? "page" : "pages"} ·{" "}
                  {formatBytes(file.size)}
                </span>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={model.removeFile}
                aria-label={id ? "Hapus PDF" : "Remove PDF"}
              >
                <XIcon />
              </Button>
            </CardContent>
          </Card>
          <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <PdfSignPreview model={model} />
            <SignaturePanel model={model} />
          </div>
          {model.exportPdf.error && (
            <p role="alert" className="rounded-md bg-error-container p-3 text-on-error-container">
              <ProcessingErrorMessage>{model.exportPdf.error.message}</ProcessingErrorMessage>
            </p>
          )}
          {result && (
            <div className="rounded-xl bg-tertiary-container p-4 text-on-tertiary-container">
              <p>
                {id ? "PDF bertanda tangan siap ·" : "Signed PDF ready ·"} {formatBytes(file.size)}{" "}
                → {formatBytes(result.bytes)}
              </p>
              <Button
                className="mt-3"
                render={
                  <a
                    href={result.url}
                    download={`${file.name.replace(/\.pdf$/i, "")}-signed.pdf`}
                    aria-label={id ? "Unduh PDF yang ditandatangani" : "Download signed PDF"}
                  />
                }
                nativeButton={false}
              >
                {id ? "Unduh PDF bertanda tangan" : "Download signed PDF"}
              </Button>
            </div>
          )}
          <Button
            className="self-end"
            disabled={model.placements.length === 0 || model.exportPdf.isPending}
            onClick={model.createPdf}
          >
            <FileSignatureIcon />
            {model.exportPdf.isPending
              ? id
                ? "Menyiapkan PDF…"
                : "Preparing PDF…"
              : id
                ? `Buat PDF bertanda tangan (${model.placements.length})`
                : `Create signed PDF (${model.placements.length})`}
          </Button>
        </>
      )}
    </div>
  )
}
