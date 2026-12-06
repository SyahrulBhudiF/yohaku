import { FileSpreadsheetIcon, TablePropertiesIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { convertPdfToExcelBatch } from "../process"
import { usePdfToExcel } from "../use-pdf-to-excel"

export function PdfToExcelPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfToExcel()
  const error = model.selectionError ?? model.convert.error?.message

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-to-excel" japanese="PDFをExcelに変換">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "PDF ke Excel" : "PDF to Excel"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah teks yang bisa diseleksi dari PDF menjadi file Excel yang bisa diedit. Setiap halaman menjadi satu lembar kerja."
            : "Turn selectable PDF text into an editable workbook. Each PDF page becomes a worksheet."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/pdf,.pdf"
        file={model.file}
        icon={FileSpreadsheetIcon}
        helperText={`PDF · ${id ? "maks." : "up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={convertPdfToExcelBatch}
      />
      <p className="text-sm text-muted-foreground">
        {id
          ? "Posisi teks menentukan kolom. Hasilnya paling baik untuk tabel sederhana. PDF hasil pindai memerlukan OCR dan tidak didukung."
          : "Columns are inferred from text positions. This works best for simple tables; scanned PDFs need OCR and are not supported."}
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
          <TablePropertiesIcon />
          {model.convert.isPending
            ? id
              ? "Mengonversi PDF…"
              : "Converting PDF…"
            : id
              ? "Konversi ke Excel"
              : "Convert to Excel"}
        </Button>
      )}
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
