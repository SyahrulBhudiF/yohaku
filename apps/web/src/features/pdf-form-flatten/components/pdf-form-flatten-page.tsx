import { AlertTriangleIcon, FileCheck2Icon, FileTextIcon, Loader2Icon, XIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { formatBytes } from "@/libs/utils/format"
import { MAX_PDF_BYTES, MAX_PDF_FORM_FIELDS, MAX_PDF_PAGES } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { processPdfFormFlattenBatch } from "../process"
import { usePdfFormFlatten } from "../use-pdf-form-flatten"

export function PdfFormFlattenPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfFormFlatten()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-form-flatten" japanese="PDFフォームをフラット化">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Kunci isian formulir PDF" : "Flatten PDF forms"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Pertahankan isian yang terlihat dan hapus kolom yang bisa diedit. PDF diproses di perangkat ini."
            : "Keep filled form values visible while removing the editable form fields. Your PDF is processed on this device."}
        </p>
      </ToolPageHeader>

      {!model.file ? (
        <FileDropzone
          accept="application/pdf,.pdf"
          file={null}
          icon={FileTextIcon}
          helperText={
            id
              ? `Formulir PDF · maks. ${MAX_PDF_BYTES / 1024 / 1024} MB per file`
              : `PDF forms · up to ${MAX_PDF_BYTES / 1024 / 1024} MB per file`
          }
          onSelect={model.selectFile}
          onRemove={model.removeFile}
          convertBatch={processPdfFormFlattenBatch}
        />
      ) : (
        <Card size="sm">
          <CardContent className="flex items-center gap-3 p-3">
            <FileTextIcon className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{model.file.name}</p>
              <p className="text-sm text-muted-foreground">{formatBytes(model.file.size)}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={id ? "Hapus PDF" : "Remove PDF"}
              onClick={model.removeFile}
            >
              <XIcon />
            </Button>
          </CardContent>
        </Card>
      )}

      <aside className="flex gap-3 rounded-xl bg-secondary-container p-4 text-on-secondary-container">
        <AlertTriangleIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="text-sm">
          <p className="font-medium">
            {id
              ? "PDF yang dihasilkan tidak lagi memiliki kolom isian"
              : "Flattening changes the PDF"}
          </p>
          <p className="mt-1">
            {id
              ? "Isian tidak bisa dikembalikan menjadi kolom yang bisa diedit. Ini bukan cara menyensor informasi. Isian yang terlihat masih bisa disalin. Perubahan ini dapat membatalkan tanda tangan digital."
              : "The output can’t be turned back into editable fields. This is not secure redaction. Visible values can still be copied. Rewriting may invalidate digital signatures."}
          </p>
        </div>
      </aside>

      {model.error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{model.error}</ProcessingErrorMessage>
        </p>
      )}

      {model.file && (
        <Button
          className="w-full"
          disabled={model.flatten.isPending}
          aria-busy={model.flatten.isPending}
          onClick={() => model.flatten.mutate(model.file!.file)}
        >
          {model.flatten.isPending ? <Loader2Icon className="animate-spin" /> : <FileCheck2Icon />}
          {model.flatten.isPending
            ? id
              ? "Mengunci isian PDF…"
              : "Flattening PDF…"
            : id
              ? "Kunci isian dan unduh PDF"
              : "Flatten and download PDF"}
        </Button>
      )}

      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={
            id
              ? `${model.result.fieldCount} isian dikunci · ${model.result.pageCount} halaman`
              : `${model.result.fieldCount} ${model.result.fieldCount === 1 ? "field" : "fields"} flattened · ${model.result.pageCount} ${model.result.pageCount === 1 ? "page" : "pages"}`
          }
        />
      )}

      <p className="text-xs text-muted-foreground">
        {id
          ? `Mendukung AcroForm standar, bukan hasil pindai atau formulir XFA. PDF bersandi, formulir tanpa kolom interaktif, dan PDF dengan lebih dari ${MAX_PDF_PAGES.toLocaleString("id-ID")} halaman atau ${MAX_PDF_FORM_FIELDS} kolom tidak didukung.`
          : `Supports standard PDF AcroForms, not scanned pages or XFA forms. Password-protected files, forms without interactive fields, and PDFs with more than ${MAX_PDF_PAGES.toLocaleString("en-US")} pages or ${MAX_PDF_FORM_FIELDS} fields are not supported.`}
      </p>
    </div>
  )
}
