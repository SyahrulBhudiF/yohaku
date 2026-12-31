import { ScanTextIcon } from "lucide-react"

import { Progress } from "@/components/ui/progress"
import {
  describePdfOcrProgress,
  pdfOcrProgressFraction,
} from "@/features/pdf-tools/components/pdf-ocr-options"
import type { PdfOcrProgress } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { cn } from "@/libs/utils/cn"

export function PdfOcrProgressCard({ progress }: { readonly progress: PdfOcrProgress }) {
  const id = useLocale((state) => state.locale) === "id"
  const label = describePdfOcrProgress(progress, id)
  const fraction = pdfOcrProgressFraction(progress)

  return (
    <div className="relative overflow-hidden rounded-xl border border-primary/25 bg-primary-container/60 p-4 text-on-primary-container">
      <svg
        aria-hidden="true"
        viewBox="0 0 140 140"
        className="progress-garden pointer-events-none absolute -top-10 -right-8 size-32 origin-center text-tertiary/20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        data-active="true"
      >
        <circle cx="70" cy="70" r="22" />
        <circle cx="70" cy="70" r="38" />
        <circle cx="70" cy="70" r="54" />
      </svg>
      <div className="relative flex items-center gap-3">
        <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface-container-lowest text-primary">
          <span
            aria-hidden="true"
            className="progress-ripple absolute inset-0 rounded-full border-2 border-primary/35"
          />
          <span
            aria-hidden="true"
            className="progress-ripple progress-ripple-late absolute inset-0 rounded-full border-2 border-primary/25"
          />
          <ScanTextIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <output aria-live="polite" className="block font-medium">
            {label}
          </output>
          <p className="mt-0.5 text-sm text-on-primary-container/75">
            {id ? "PDF tetap di browser ini." : "Your PDF stays in this browser."}
          </p>
        </div>
      </div>
      <Progress
        className="relative mt-3"
        value={fraction ?? null}
        max={1}
        aria-label={id ? "Progres OCR" : "OCR progress"}
        getAriaValueText={() => label}
        trackClassName="h-2.5 bg-primary/15"
        indicatorClassName={cn(
          "progress-bar relative rounded-full bg-primary",
          fraction === undefined && "progress-bar-indeterminate",
        )}
      />
    </div>
  )
}
