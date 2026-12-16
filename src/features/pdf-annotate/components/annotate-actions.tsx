import { Loader2Icon, StampIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ConversionResult } from "@/features/tools/components/conversion-result"

import type { PdfAnnotateResult } from "../store"

export function AnnotateActions({
  id,
  mode,
  isAnnotating,
  onApply,
  result,
}: {
  readonly id: boolean
  readonly mode: "numbers" | "watermark"
  readonly isAnnotating: boolean
  readonly onApply: () => void
  readonly result: PdfAnnotateResult | null
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" onClick={onApply} disabled={isAnnotating}>
          {isAnnotating ? <Loader2Icon className="animate-spin" /> : <StampIcon />}
          {isAnnotating
            ? id
              ? "Menerapkan…"
              : "Applying…"
            : mode === "numbers"
              ? id
                ? "Tambahkan nomor halaman"
                : "Add page numbers"
              : id
                ? "Tambahkan watermark"
                : "Add watermark"}
        </Button>
      </div>

      {result && (
        <ConversionResult
          url={result.url}
          fileName={result.fileName}
          inputBytes={result.inputBytes}
          outputBytes={result.outputBytes}
          detail={id ? `${result.pages} halaman diberi anotasi` : `${result.pages} pages annotated`}
        />
      )}

      <p className="text-xs text-muted-foreground">
        {id
          ? "Anotasi menulis ulang PDF sehingga tanda tangan digital yang ada bisa tidak berlaku. PDF bersandi tidak didukung; buka kuncinya terlebih dahulu."
          : "Annotations rewrite the PDF, so existing digital signatures may be invalidated. Password-protected PDFs are not supported; unlock them first."}
      </p>
    </>
  )
}
