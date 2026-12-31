import { MAX_PDF_OCR_PAGES, type PdfOcrProgress } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"

export function PdfOcrOptions({
  idPrefix,
  recognizeScannedPages,
  preferAccuracy,
  disabled,
  onRecognizeChange,
  onAccuracyChange,
}: {
  readonly idPrefix: string
  readonly recognizeScannedPages: boolean
  readonly preferAccuracy: boolean
  readonly disabled: boolean
  readonly onRecognizeChange: (value: boolean) => void
  readonly onAccuracyChange: (value: boolean) => void
}) {
  const id = useLocale((state) => state.locale) === "id"

  return (
    <>
      <label
        htmlFor={`${idPrefix}-ocr`}
        className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
      >
        <input
          id={`${idPrefix}-ocr`}
          type="checkbox"
          aria-labelledby={`${idPrefix}-ocr-label`}
          aria-describedby={`${idPrefix}-ocr-hint`}
          checked={recognizeScannedPages}
          onChange={(event) => onRecognizeChange(event.target.checked)}
          disabled={disabled}
          className="mt-1 size-4 accent-primary"
        />
        <span className="flex flex-col gap-1">
          <span id={`${idPrefix}-ocr-label`} className="text-sm font-medium">
            {id ? "Baca teks hasil pindai dengan OCR" : "Recognize scanned pages with OCR"}
          </span>
          <span id={`${idPrefix}-ocr-hint`} className="text-sm text-muted-foreground">
            {id
              ? `Browser mengunduh data OCR saat pertama digunakan. PDF tetap di browser ini. Maksimal ${MAX_PDF_OCR_PAGES} halaman hasil pindai per file.`
              : `First use downloads recognition data; your PDF stays in this browser. Up to ${MAX_PDF_OCR_PAGES} scanned pages per file.`}
          </span>
        </span>
      </label>
      <label
        htmlFor={`${idPrefix}-accuracy`}
        className="flex items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4"
      >
        <input
          id={`${idPrefix}-accuracy`}
          type="checkbox"
          aria-labelledby={`${idPrefix}-accuracy-label`}
          aria-describedby={`${idPrefix}-accuracy-hint`}
          checked={preferAccuracy}
          onChange={(event) => onAccuracyChange(event.target.checked)}
          disabled={disabled}
          className="mt-1 size-4 accent-primary"
        />
        <span className="flex flex-col gap-1">
          <span id={`${idPrefix}-accuracy-label`} className="text-sm font-medium">
            {id ? "Utamakan akurasi OCR" : "Prefer higher accuracy"}
          </span>
          <span id={`${idPrefix}-accuracy-hint`} className="text-sm text-muted-foreground">
            {id
              ? "Unduhan awal lebih besar dan pemrosesan bisa lebih lama. Disarankan untuk teks Jepang, hasil pindai yang pudar, atau halaman padat teks."
              : "Uses a larger first download and can take longer. Recommended for Japanese text, faint scans, and dense pages."}
          </span>
        </span>
      </label>
    </>
  )
}

export const describePdfOcrProgress = (progress: PdfOcrProgress | null, id: boolean) =>
  progress?.phase === "loading-model"
    ? id
      ? "Memuat model OCR…"
      : "Loading OCR model…"
    : progress?.phase === "scanning"
      ? id
        ? `Memeriksa halaman ${progress.pageNumber} dari ${progress.pageCount}…`
        : `Checking PDF page ${progress.pageNumber} of ${progress.pageCount}…`
      : progress?.phase === "recognizing"
        ? id
          ? `Membaca halaman hasil pindai ${progress.pageNumber}${progress.pageEndNumber ? `–${progress.pageEndNumber}` : ""} dari ${progress.pageCount}…`
          : `Reading scanned ${progress.pageEndNumber ? "pages" : "page"} ${progress.pageNumber}${progress.pageEndNumber ? `–${progress.pageEndNumber}` : ""} of ${progress.pageCount}…`
        : progress?.phase === "rendering"
          ? id
            ? `Menyiapkan halaman hasil pindai ${progress.pageNumber}${progress.pageEndNumber ? `–${progress.pageEndNumber}` : ""} dari ${progress.pageCount}…`
            : `Rendering scanned ${progress.pageEndNumber ? "pages" : "page"} ${progress.pageNumber}${progress.pageEndNumber ? `–${progress.pageEndNumber}` : ""} of ${progress.pageCount}…`
          : id
            ? "Membaca PDF…"
            : "Reading PDF…"
