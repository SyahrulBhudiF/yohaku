import { Link } from "@tanstack/react-router"
import { ArrowUpRightIcon } from "lucide-react"
import { useState } from "react"

import { useLocale } from "@/libs/stores/locale"
import { cn } from "@/libs/utils/cn"
import { isIsolatedOcrPath, TOOLS, type ToolCategory, type ToolDefinition } from "../registry"
import { ToolPictogram } from "./tool-pictogram"
import { ToolSearch } from "./tool-search"

const SECTIONS: ReadonlyArray<{
  readonly id: ToolCategory
  readonly title: string
  readonly label: string
  readonly japanese: string
  readonly indonesian: {
    readonly title: string
    readonly label: string
  }
}> = [
  {
    id: "image",
    title: "Image tools",
    label: "Image",
    japanese: "画像",
    indonesian: {
      title: "Alat gambar",
      label: "Gambar",
    },
  },
  {
    id: "pdf",
    title: "PDF tools",
    label: "PDF",
    japanese: "PDF",
    indonesian: {
      title: "Alat PDF",
      label: "PDF",
    },
  },
  {
    id: "document",
    title: "Document tools",
    label: "Document",
    japanese: "文書",
    indonesian: {
      title: "Alat dokumen",
      label: "Dokumen",
    },
  },
  {
    id: "media",
    title: "Media tools",
    label: "Media",
    japanese: "メディア",
    indonesian: {
      title: "Alat media",
      label: "Media",
    },
  },
]

const CATEGORY_ITEMS: ReadonlyArray<{
  readonly id: ToolCategory | "all"
  readonly label: string
  readonly japanese: string
  readonly indonesian: { readonly label: string }
}> = [{ id: "all", label: "All", japanese: "すべて", indonesian: { label: "Semua" } }, ...SECTIONS]

const JAPANESE_TITLES: Record<string, string> = {
  "qr-code": "QRコード作成・読取",
  barcode: "バーコード作成・読取",
  "image-to-text": "画像からテキストへ",
  "image-convert": "画像の変換",
  "svg-to-image": "SVGから画像へ",
  "image-compress": "画像の圧縮",
  "image-batch-compress": "画像の一括圧縮",
  "image-resize": "画像のリサイズ・回転",
  "favicon-generator": "ファビコン作成",
  "image-watermark": "画像の透かし",
  "image-metadata-cleaner": "メタデータ削除",
  "image-to-pdf": "画像からPDFへ",
  "image-remove-background": "背景除去",
  "pdf-merge": "PDFの結合",
  "pdf-compress": "PDFの圧縮",
  "pdf-extract": "PDFページの抽出",
  "pdf-split": "PDFの分割",
  "pdf-reorganize": "PDFページの整理",
  "pdf-protect": "PDFの保護と解除",
  "pdf-to-image": "PDFから画像へ",
  "pdf-to-word": "PDFからWordへ",
  "pdf-to-excel": "PDFからExcelへ",
  "pdf-sign": "PDFに署名",
  "pdf-annotate": "ページ番号と透かし",
  "pdf-form-fill": "PDFフォームに入力",
  "excel-to-pdf": "ExcelからPDFへ",
  "csv-excel": "CSVとExcelの変換",
  "json-csv": "JSONとCSVの変換",
  "word-to-pdf": "WordからPDFへ",
  "powerpoint-to-pdf": "PowerPointからPDFへ",
  "markdown-to-word": "MarkdownからWordへ",
  "markdown-to-pdf": "MarkdownからPDFへ",
  "word-to-markdown": "WordからMarkdownへ",
  "pdf-to-markdown": "PDFからMarkdownへ",
  "video-to-mp3": "音声の抽出",
  "video-to-gif": "動画からGIFへ",
  "social-media-downloader": "動画のダウンロード",
}

function ToolCard({ tool, isIndonesian }: { tool: ToolDefinition; isIndonesian: boolean }) {
  const { title, description } = isIndonesian ? tool.indonesian : tool
  const card = (
    <article
      className={cn(
        "grid h-full grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 border-b border-outline-variant py-4 transition-colors motion-reduce:transition-none lg:grid-cols-[auto_1fr_1fr_auto] lg:py-5",
        tool.to ? "hover:bg-surface-container" : "opacity-60",
      )}
    >
      <ToolPictogram id={tool.id} className="row-span-2 size-12 lg:row-span-1 lg:size-16" />
      <div>
        <h3 className="text-base leading-snug font-semibold">{title}</h3>
        <p lang="ja" className="mt-0.5 text-xs text-muted-foreground">
          {JAPANESE_TITLES[tool.id]}
        </p>
      </div>
      <p className="col-start-2 text-sm text-muted-foreground lg:col-start-3">
        {description}
        {!tool.to && (isIndonesian ? " Segera hadir." : " Coming soon.")}
      </p>
      {tool.to && (
        <ArrowUpRightIcon
          aria-hidden="true"
          className="col-start-3 row-start-1 size-4 text-muted-foreground lg:col-start-4"
        />
      )}
    </article>
  )

  return tool.to ? (
    <Link
      to={tool.to}
      reloadDocument={isIsolatedOcrPath(tool.to)}
      aria-label={title}
      className="tool-card-link rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {card}
    </Link>
  ) : (
    card
  )
}

export function ToolGrid() {
  const [category, setCategory] = useState<ToolCategory | "all">("all")
  const locale = useLocale((state) => state.locale)
  const isIndonesian = locale === "id"

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="relative isolate flex flex-col gap-5 pt-4 sm:gap-6 sm:pt-6">
        <svg
          aria-hidden="true"
          viewBox="0 0 510 200"
          preserveAspectRatio="xMaxYMid meet"
          className="pointer-events-none absolute top-0 right-0 -z-10 h-24 w-[70%] max-sm:translate-x-5 sm:h-full sm:w-[55%]"
        >
          <defs>
            <radialGradient id="hero-halo" cx="50%" cy="15%" r="85%">
              <stop stopColor="var(--yohaku-sand)" stopOpacity=".19" />
              <stop offset="1" stopColor="var(--yohaku-sand)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="hero-ripples">
              <stop stopColor="var(--yohaku-sage)" stopOpacity="0" />
              <stop offset=".32" stopColor="var(--yohaku-sage)" stopOpacity=".65" />
              <stop offset="1" stopColor="var(--yohaku-sand)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hero-ink-wash" x2=".3" y2="1">
              <stop stopColor="var(--yohaku-sage)" stopOpacity=".65" />
              <stop offset="1" stopColor="var(--yohaku-ink)" />
            </linearGradient>
            <linearGradient id="hero-sage-wash" x2=".6" y2="1">
              <stop stopColor="var(--yohaku-sage)" />
              <stop offset="1" stopColor="var(--yohaku-ink)" />
            </linearGradient>
          </defs>
          <circle cx="386" cy="116" r="110" fill="url(#hero-halo)" />
          <g fill="none" stroke="url(#hero-ripples)" strokeWidth="1.4">
            <path
              id="hero-groove"
              d="M88 151C154 151 158 98 222 119S263 174 343 174Q430 174 470 128"
            />
            <use href="#hero-groove" y="5" />
            <use href="#hero-groove" y="10" />
            <use href="#hero-groove" y="15" />
            <use href="#hero-groove" y="20" />
          </g>
          <g transform="translate(279 40) scale(1.15)">
            <path d="M0 0h58v58H0z" fill="url(#hero-ink-wash)" />
            <path d="M0 58 58 0v58z" fill="var(--yohaku-sage)" />
            <circle cx="91" cy="29" r="29" fill="var(--yohaku-sand)" />
            <path d="M91 0a29 29 0 0 0 0 58z" fill="url(#hero-sage-wash)" />
            <path d="M0 62h58v58H0z" fill="var(--yohaku-sand)" />
            <path d="M0 120 58 62v58z" fill="var(--yohaku-sage)" />
            <path d="M62 62h58v58H62z" fill="var(--yohaku-ink)" />
            <circle cx="91" cy="91" r="20" fill="var(--yohaku-paper)" />
          </g>
          <g className="hidden text-[var(--yohaku-sage)] sm:block">
            <path
              d="M482-5c-18 9-24 28-32 41-8 13-8 28-17 52m28-71c-12 8-19 10-35 12m28 0c-13 8-20 12-30 25m22-4c-11 6-18 13-28 19m33-29c8 9 11 17 20 24m-12-38c10 6 16 14 23 24m-17-36c13 1 23 6 32 15"
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
            <path
              d="M461 17c-11 0-19 2-24 8 12-2 17-4 24-8Zm-17 10c-10-4-19-2-27 1 12 2 19 3 27-1Zm-3 10c-12 1-19 8-25 14 12-4 19-8 25-14Zm-11 10c-8 2-12 7-16 13 8-3 13-6 16-13Zm8 9c-12 3-18 9-24 18 11-6 19-11 24-18Zm0 15c-7 8-8 17-7 26 5-10 8-18 7-26Zm6-19c-1 10 1 17 6 25 1-10-1-17-6-25Zm13-5c2 9 8 15 15 19-4-9-7-15-15-19Zm1-15c-1 8 0 14 4 20 2-7 1-14-4-20Zm14 5c1 9 5 14 12 19-3-9-6-15-12-19Zm-5-24c-5 10-4 15-2 21 5-9 5-15 2-21Zm13 4c4-7 10-9 16-8-6 1-7 6-16 8Zm7 4c1 9 5 14 11 19-2-9-5-16-11-19Z"
              fill="currentColor"
            />
          </g>
        </svg>
        <div className="flex w-[72%] flex-col gap-2">
          <h1 className="text-[clamp(1.5rem,7.5vw,1.875rem)] leading-tight font-semibold tracking-tight sm:text-4xl lg:text-5xl">
            {isIndonesian ? "Alat sehari-hari." : "Everyday tools."}
          </h1>
          <p lang="ja" className="text-sm text-muted-foreground lg:text-xl">
            日々のツール{" "}
            <span
              aria-hidden="true"
              className="ml-2 inline-block w-10 align-middle border-t border-outline"
            />
          </p>
        </div>
        <div className="sm:w-3/5">
          <ToolSearch />
        </div>
      </div>
      <nav
        aria-label={isIndonesian ? "Kategori alat" : "Tool categories"}
        className="flex flex-wrap items-start justify-between gap-x-2 gap-y-4 sm:justify-start sm:gap-x-12"
      >
        {CATEGORY_ITEMS.map((item) => {
          const active = category === item.id

          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(item.id)}
              className="group flex flex-col items-start gap-1.5 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              <span
                lang="ja"
                className={cn(
                  "text-[0.6875rem] leading-none tracking-wide transition-colors",
                  active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
                )}
              >
                {item.japanese}
              </span>
              <span
                className={cn(
                  "border-b-2 pb-1 text-sm leading-none font-medium transition-colors",
                  active
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground group-hover:text-foreground",
                )}
              >
                {isIndonesian ? item.indonesian.label : item.label}
              </span>
            </button>
          )
        })}
      </nav>
      {SECTIONS.map((section, sectionIndex) => {
        if (category !== "all" && category !== section.id) return null

        const tools = TOOLS.filter((tool) => tool.category === section.id)

        if (tools.length === 0) return null

        const { title } = isIndonesian ? section.indonesian : section

        return (
          <section key={section.id}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-outline-variant py-4">
              <span className="text-xs tabular-nums text-muted-foreground">
                {String(sectionIndex + 1).padStart(2, "0")}
              </span>
              <h2 className="text-xl font-medium">{title}</h2>
              <span lang="ja" className="text-sm text-muted-foreground">
                {section.japanese}
              </span>
              <span className="ml-auto text-xs text-muted-foreground">
                {String(tools.length).padStart(2, "0")} {isIndonesian ? "alat" : "utilities"}
              </span>
            </div>
            <div className="grid gap-x-8 md:grid-cols-2">
              {tools.map((tool) => (
                <ToolCard key={tool.id} tool={tool} isIndonesian={isIndonesian} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
