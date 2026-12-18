import { Context, Effect, Layer } from "effect"

import {
  PdfCompressionError,
  PdfDecryptionError,
  PdfEncryptionError,
  PdfPasswordError,
  PdfProcessingError,
  PdfReorganizationError,
} from "@/infrastructure/errors/pdf"
import type { ImagePdfPageSize } from "@/libs/schemas/pdf"
import type { PdfCompressOptions, PdfCompressionResult } from "@/libs/utils/pdf/qpdf"
import type { PdfDocumentOutput } from "@/libs/utils/pdf/qpdf"
import { imagesToPdf, type PdfImageInput } from "@/libs/utils/pdf/images-to-pdf"
import { signPdf, type SignaturePlacement } from "@/libs/utils/pdf/sign"
import {
  compressPdf,
  makePdfBatchCompressor,
  mergePages,
  splitPdf,
  extractPages,
  reorganizePages,
  protectPdf,
  unlockPdf,
  type PdfMergePage,
  type PdfOutput,
  type PdfReorganizationPage,
  type PdfSplitRequest,
} from "@/libs/utils/pdf/qpdf"

export class PdfProcessor extends Context.Service<
  PdfProcessor,
  {
    readonly mergePages: (
      pages: ReadonlyArray<PdfMergePage>,
    ) => Effect.Effect<Uint8Array<ArrayBuffer>, PdfPasswordError | PdfProcessingError>
    readonly compress: (
      file: File,
      options?: PdfCompressOptions,
    ) => Effect.Effect<PdfCompressionResult, PdfPasswordError | PdfCompressionError>
    /** Runs `use` with a bounded qpdf pool; the pool closes when `use` ends. */
    readonly withBatchCompressor: <A, E>(
      use: (
        compress: (
          file: File,
          options?: PdfCompressOptions,
        ) => Effect.Effect<PdfCompressionResult, PdfPasswordError | PdfCompressionError>,
      ) => Effect.Effect<A, E>,
    ) => Effect.Effect<A, E | PdfCompressionError>
    readonly split: (
      request: PdfSplitRequest,
    ) => Effect.Effect<ReadonlyArray<PdfOutput>, PdfPasswordError | PdfProcessingError>
    readonly extractPages: (
      file: File,
      pages: ReadonlyArray<number>,
      password?: string,
    ) => Effect.Effect<Uint8Array<ArrayBuffer>, PdfPasswordError | PdfProcessingError>
    readonly reorganizePages: (
      file: File,
      pages: ReadonlyArray<PdfReorganizationPage>,
      password?: string,
    ) => Effect.Effect<Uint8Array<ArrayBuffer>, PdfPasswordError | PdfReorganizationError>
    readonly protect: (
      file: File,
      password: string,
    ) => Effect.Effect<PdfDocumentOutput, PdfEncryptionError>
    readonly unlock: (
      file: File,
      password: string,
    ) => Effect.Effect<PdfDocumentOutput, PdfPasswordError | PdfDecryptionError>
    readonly imagesToPdf: (
      images: ReadonlyArray<PdfImageInput>,
      pageSize: ImagePdfPageSize,
    ) => Effect.Effect<Uint8Array<ArrayBuffer>, PdfProcessingError>
    readonly sign: (
      file: File,
      placements: ReadonlyArray<SignaturePlacement>,
    ) => Effect.Effect<Blob, PdfProcessingError>
  }
>()("yohaku/infrastructure/services/PdfProcessor") {
  static readonly layer = Layer.succeed(
    PdfProcessor,
    PdfProcessor.of({
      mergePages,
      compress: compressPdf,
      withBatchCompressor: (use) =>
        Effect.gen(function* () {
          const compress = yield* makePdfBatchCompressor

          return yield* use(compress)
        }).pipe(Effect.scoped),
      split: splitPdf,
      extractPages,
      reorganizePages,
      protect: protectPdf,
      unlock: unlockPdf,
      imagesToPdf,
      sign: signPdf,
    }),
  )
}
