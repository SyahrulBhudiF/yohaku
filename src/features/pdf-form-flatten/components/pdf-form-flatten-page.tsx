import { AlertTriangleIcon, FileCheck2Icon, FileTextIcon, Loader2Icon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PdfDropzone } from "@/features/pdf-tools/components/pdf-dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { formatBytes } from "@/libs/utils/format"
import { usePdfFormFlatten } from "../use-pdf-form-flatten"

export function PdfFormFlattenPage() {
  const model = usePdfFormFlatten()

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-form-flatten" japanese="PDFフォームをフラット化">
        <h1 className="text-3xl font-normal tracking-tight">Flatten PDF forms</h1>
        <p className="text-muted-foreground">
          Keep filled form values visible while removing the editable form fields. Your PDF is
          processed on this device.
        </p>
      </ToolPageHeader>

      {!model.file ? (
        <PdfDropzone
          onFiles={(files) => model.selectFile(files[0])}
          label="Drop a PDF with form fields here, or click to browse"
        />
      ) : (
        <Card size="sm">
          <CardContent className="flex items-center gap-3 p-3">
            <FileTextIcon className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{model.file.name}</p>
              <p className="text-sm text-muted-foreground">{formatBytes(model.file.size)}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Remove PDF" onClick={model.removeFile}>
              <XIcon />
            </Button>
          </CardContent>
        </Card>
      )}

      <aside className="flex gap-3 rounded-xl bg-secondary-container p-4 text-on-secondary-container">
        <AlertTriangleIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <div className="text-sm">
          <p className="font-medium">Flattening changes the PDF</p>
          <p className="mt-1">
            The output can’t be turned back into editable fields. This is not secure redaction.
            Visible values can still be copied. Rewriting may invalidate digital signatures.
          </p>
        </div>
      </aside>

      {model.error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {model.error}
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
          {model.flatten.isPending ? "Flattening PDF…" : "Flatten and download PDF"}
        </Button>
      )}

      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={`${model.result.fieldCount} ${model.result.fieldCount === 1 ? "field" : "fields"} flattened · ${model.result.pageCount} ${model.result.pageCount === 1 ? "page" : "pages"}`}
        />
      )}

      <p className="text-xs text-muted-foreground">
        Supports standard PDF AcroForms, not scanned pages or XFA forms. Password-protected files,
        forms without interactive fields, and PDFs with more than 2,000 pages or 300 fields are not
        supported.
      </p>
    </main>
  )
}
