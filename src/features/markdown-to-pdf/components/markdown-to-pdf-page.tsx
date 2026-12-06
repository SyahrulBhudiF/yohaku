import { MarkdownConverterPage } from "@/features/document-tools/components/markdown-converter-page"
import { useLocale } from "@/libs/stores/locale"
import { convertMarkdownToPdf, convertMarkdownToPdfBatch } from "../process"
import { useMarkdownToPdfStore } from "../store"

export function MarkdownToPdfPage() {
  const id = useLocale((state) => state.locale === "id")
  const store = useMarkdownToPdfStore()

  return (
    <MarkdownConverterPage
      {...store}
      id="markdown-to-pdf"
      japanese="MarkdownからPDFへ"
      title={id ? "Markdown ke PDF" : "Markdown to PDF"}
      description={
        id
          ? "Ubah teks Markdown atau file .md menjadi PDF berhalaman dengan teks yang bisa dicari, langsung di browser."
          : "Turn Markdown text or a .md file into a paginated, searchable PDF in your browser."
      }
      actionLabel={id ? "Konversi ke PDF" : "Convert to PDF"}
      pendingLabel={id ? "Membuat PDF…" : "Creating PDF…"}
      convert={convertMarkdownToPdf}
      convertBatch={convertMarkdownToPdfBatch}
    />
  )
}
