import { MarkdownConverterPage } from "@/features/document-tools/components/markdown-converter-page"
import { useLocale } from "@/libs/stores/locale"
import { useMarkdownToWordStore } from "../store"
import { convertMarkdownToWord, convertMarkdownToWordBatch } from "../process"

export function MarkdownToWordPage() {
  const id = useLocale((state) => state.locale === "id")
  const store = useMarkdownToWordStore()

  return (
    <MarkdownConverterPage
      {...store}
      id="markdown-to-word"
      japanese="MarkdownからWordへ"
      title={id ? "Markdown ke Word" : "Markdown to Word"}
      description={
        id
          ? "Ubah teks Markdown atau file .md menjadi dokumen DOCX yang bisa diedit, langsung di browser."
          : "Convert Markdown text or a .md file into an editable DOCX document in your browser."
      }
      actionLabel={id ? "Konversi ke Word" : "Convert to Word"}
      pendingLabel={id ? "Membuat dokumen Word…" : "Creating Word document…"}
      convert={convertMarkdownToWord}
      convertBatch={convertMarkdownToWordBatch}
    />
  )
}
