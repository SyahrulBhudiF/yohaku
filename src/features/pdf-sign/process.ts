import { Effect } from "effect"

import { runEffect } from "@/infrastructure/runtime"
import { PdfProcessor } from "@/infrastructure/services/pdf-processor"
import type { SignaturePlacement } from "@/libs/utils/pdf/sign"

export type { SignaturePlacement } from "@/libs/utils/pdf/sign"

/** Encrypted PDFs are not supported. */
const signPdfProgram = Effect.fn("PdfSign.process")(function* (
  file: File,
  placements: readonly SignaturePlacement[],
) {
  const processor = yield* PdfProcessor

  return yield* processor.sign(file, placements)
})

export const signPdf = (file: File, placements: readonly SignaturePlacement[]): Promise<Blob> =>
  runEffect(signPdfProgram(file, placements))
