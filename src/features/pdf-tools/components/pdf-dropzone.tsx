import { FileUpIcon } from "lucide-react"

import { Dropzone } from "@/components/dropzone"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"

interface PdfDropzoneProps {
  readonly onFiles: (files: Array<File>) => void
  readonly multiple?: boolean
  readonly compact?: boolean
  readonly disabled?: boolean
  readonly label?: string | undefined
  readonly hint?: string | undefined
}

export function PdfDropzone({
  onFiles,
  multiple = false,
  compact = false,
  disabled = false,
  label,
  hint,
}: PdfDropzoneProps) {
  const id = useLocale((state) => state.locale) === "id"
  const limit = MAX_PDF_BYTES / 1024 / 1024

  return (
    <Dropzone
      icon={FileUpIcon}
      accept="application/pdf,.pdf"
      multiple={multiple}
      compact={compact}
      disabled={disabled}
      label={
        label ??
        (id
          ? "Seret PDF ke sini atau klik untuk memilih"
          : multiple
            ? "Drop PDFs here, or click to browse"
            : "Drop a PDF here, or click to browse")
      }
      hint={
        hint ??
        (id
          ? `PDF · maks. ${limit} MB${multiple ? " per file" : ""}`
          : `PDF · up to ${limit} MB${multiple ? " each" : ""}`)
      }
      onFiles={(files) => onFiles([...files])}
    />
  )
}
