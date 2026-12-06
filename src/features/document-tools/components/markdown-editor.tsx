import { useLocale } from "@/libs/stores/locale"

export function MarkdownEditor({
  value,
  onChange,
  disabled,
}: {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly disabled: boolean
}) {
  const id = useLocale((state) => state.locale === "id")

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="markdown-source" className="text-sm font-medium">
          {id ? "Teks Markdown" : "Markdown source"}
        </label>
      </div>
      <textarea
        id="markdown-source"
        aria-describedby="markdown-help markdown-length"
        spellCheck={false}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={
          id
            ? "# Judul\n\nTulis atau tempel teks Markdown di sini…"
            : "# A little space\n\nWrite or paste Markdown here…"
        }
        className="min-h-80 w-full resize-y rounded-xl border border-outline bg-surface-container-low p-4 font-mono text-sm leading-6 text-on-surface outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
      />
      <p id="markdown-help" className="text-xs text-muted-foreground">
        {id
          ? "Mendukung judul, paragraf, penekanan teks, tautan, daftar, kutipan, blok kode, dan tabel sederhana. Teks Anda tetap di browser ini."
          : "Supports headings, paragraphs, emphasis, links, lists, quotes, code blocks and simple tables. Your text stays in this browser."}
      </p>
    </section>
  )
}
