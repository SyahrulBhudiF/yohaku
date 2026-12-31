import { describe, expect, it } from "vitest"

import {
  describePdfOcrBatchProgress,
  describePdfOcrProgress,
  pdfOcrProgressFraction,
} from "@/features/pdf-tools/components/pdf-ocr-options"

describe("PDF OCR progress descriptions", () => {
  it("names a single scanned page without repeating its number", () => {
    const single = { phase: "recognizing", pageNumber: 2, pageEndNumber: 2, pageCount: 3 } as const
    const range = { phase: "recognizing", pageNumber: 2, pageEndNumber: 4, pageCount: 6 } as const

    expect(describePdfOcrProgress(single, false)).toBe("Reading scanned page 2 of 3…")
    expect(describePdfOcrProgress(range, false)).toBe("Reading scanned pages 2–4 of 6…")
    expect(describePdfOcrProgress(single, true)).toBe("Membaca halaman hasil pindai 2 dari 3…")
    expect(describePdfOcrProgress(range, true)).toBe("Membaca halaman hasil pindai 2–4 dari 6…")
  })

  it("advances the progress fraction through the OCR phases", () => {
    const loading = { phase: "loading-model", pageNumber: 1, pageCount: 4 } as const
    const scanning = { phase: "scanning", pageNumber: 1, pageCount: 4 } as const
    const rendering = { phase: "rendering", pageNumber: 1, pageEndNumber: 1, pageCount: 4 } as const
    const recognizing = {
      phase: "recognizing",
      pageNumber: 1,
      pageEndNumber: 2,
      pageCount: 4,
    } as const

    expect(pdfOcrProgressFraction(loading)).toBeUndefined()
    expect(pdfOcrProgressFraction(scanning)).toBeCloseTo(0.1)
    expect(pdfOcrProgressFraction(rendering)).toBeCloseTo(0.3)
    expect(pdfOcrProgressFraction(recognizing)).toBeCloseTo(0.7)
    expect(describePdfOcrBatchProgress(recognizing, false)).toEqual({
      label: "Reading scanned pages 1–2 of 4…",
      fraction: 0.7,
    })
  })
})
