import { Effect, Result, Schema } from "effect"

import { BatchImageError } from "@/infrastructure/errors/image"
import { runEffect } from "@/infrastructure/runtime"
import { imageWorkerLimit } from "@/libs/utils/image-codec"
import { uniqueFileName } from "@/libs/utils/file"
import { interruptOnAbort } from "@/libs/utils/abort-signal"
import { createZipWriter } from "@/libs/utils/zip"
import {
  BatchCompressInputSchema,
  BatchConvertInputSchema,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  type BatchCompressInput,
  type BatchConvertInput,
  type BatchCompressOutput,
  type BatchCompressedFailure,
  type BatchCompressedItem,
  type BatchImageInputFile,
} from "@/libs/schemas/image"
import { processImageToolEffect, type ImageToolMode, type ProcessImageOutput } from "./process"

export type BatchImageRetained = {
  readonly id: string
  readonly blob: Blob
  readonly fileName: string
  readonly mimeType: string
  readonly inputBytes: number
  readonly outputBytes: number
}

export type BatchImageRunOptions = {
  readonly retain?: ReadonlyArray<BatchImageRetained>
  readonly onStart?: (id: string) => void
  readonly onPrepared?: (entry: BatchImageRetained) => void
  readonly onSettled?: (id: string, ok: boolean) => void
  readonly signal?: AbortSignal
}

const programEffect = Effect.fn("ImageBatch.process")(function* (
  mode: ImageToolMode,
  input: BatchConvertInput | BatchCompressInput,
  run: BatchImageRunOptions = {},
) {
  if (input.files.length === 0) {
    return yield* new BatchImageError({ message: "Add at least one image." })
  }

  if (input.files.length > MAX_IMAGE_FILES) {
    return yield* new BatchImageError({
      message: `You can ${mode} at most ${MAX_IMAGE_FILES} images at once.`,
    })
  }

  const decoded = yield* (
    mode === "convert"
      ? Schema.decodeUnknownEffect(BatchConvertInputSchema)(input).pipe(
          Effect.map((value) => ({ ...value, vectorPreset: value.vectorPreset })),
        )
      : Schema.decodeUnknownEffect(BatchCompressInputSchema)(input).pipe(
          Effect.map((value) => ({ ...value, vectorPreset: "high" as const })),
        )
  ).pipe(
    Effect.mapError(() => new BatchImageError({ message: "The batch settings are not valid." })),
  )
  const totalBytes = decoded.files.reduce((total, entry) => total + entry.file.size, 0)

  if (totalBytes > MAX_IMAGE_TOTAL_BYTES) {
    return yield* new BatchImageError({
      message: `The combined images can be at most ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB.`,
    })
  }

  const retained = new Map((run.retain ?? []).map((entry) => [entry.id, entry]))
  const outcomes = yield* Effect.forEach(
    decoded.files,
    (entry) => {
      const kept = retained.get(entry.id)

      if (kept) {
        return Effect.succeed({
          entry,
          result: Result.succeed({
            blob: kept.blob,
            fileName: kept.fileName,
            mimeType: kept.mimeType,
            originalBytes: kept.inputBytes,
            resultBytes: kept.outputBytes,
          } satisfies ProcessImageOutput),
        })
      }

      return Effect.result(
        Effect.suspend(() => {
          run.onStart?.(entry.id)

          return processImageToolEffect({
            mode,
            file: entry.file,
            format: decoded.format,
            quality: decoded.quality,
            vectorPreset: decoded.vectorPreset,
          })
        }),
      ).pipe(
        Effect.tap((result) =>
          Effect.sync(() => run.onSettled?.(entry.id, Result.isSuccess(result))),
        ),
        Effect.map((result) => ({ entry, result })),
      )
    },
    // The bounded pool overlaps independent conversions without loading the
    // whole batch's decoded pixels into memory at once.
    { concurrency: imageWorkerLimit() },
  )
  const items: Array<BatchCompressedItem> = []
  const failures: Array<BatchCompressedFailure> = []
  const successes: Array<{ entry: BatchImageInputFile; output: ProcessImageOutput }> = []

  for (const outcome of outcomes) {
    if (Result.isFailure(outcome.result)) {
      failures.push({
        id: outcome.entry.id,
        name: outcome.entry.name,
        message: outcome.result.failure.message,
      })
    } else {
      successes.push({ entry: outcome.entry, output: outcome.result.success })
    }
  }

  if (successes.length === 0) {
    return yield* new BatchImageError({
      message: failures[0]?.message ?? `Could not ${mode} any of these images.`,
      failures,
    })
  }

  const writer = createZipWriter()
  const used = new Set<string>()
  let outputBytes = 0

  for (const success of successes) {
    const output = success.output
    const bytes = new Uint8Array(
      yield* Effect.tryPromise({
        try: () => output.blob.arrayBuffer(),
        catch: (cause) =>
          new BatchImageError({ message: `Could not read ${output.fileName}.`, cause }),
      }),
    )
    const fileName = uniqueFileName(output.fileName.replaceAll(/[/\\:]/g, "_"), used)

    writer.add(fileName, bytes)
    outputBytes += output.resultBytes
    run.onPrepared?.({
      id: success.entry.id,
      blob: output.blob,
      fileName: output.fileName,
      mimeType: output.mimeType,
      inputBytes: output.originalBytes,
      outputBytes: output.resultBytes,
    })
    items.push({
      id: success.entry.id,
      fileName,
      inputBytes: output.originalBytes,
      outputBytes: output.resultBytes,
      mimeType: output.mimeType,
    })
  }

  const blob = writer.finish()
  const error = writer.error()

  if (error) {
    return yield* new BatchImageError({ message: "Could not create the ZIP archive." })
  }

  return {
    blob,
    fileName: mode === "convert" ? "converted-images.zip" : "compressed-images.zip",
    inputBytes: totalBytes,
    outputBytes,
    zipBytes: blob.size,
    items,
    failures,
  }
})

const program = (
  mode: ImageToolMode,
  input: BatchConvertInput | BatchCompressInput,
  run: BatchImageRunOptions = {},
) => programEffect(mode, input, run).pipe(interruptOnAbort(run.signal))

export const compressImages = (
  input: BatchCompressInput,
  run?: BatchImageRunOptions,
): Promise<BatchCompressOutput> => runEffect(program("compress", input, run))

export const processImageSelection = (
  mode: ImageToolMode,
  input: BatchConvertInput,
  run?: BatchImageRunOptions,
): Promise<ProcessImageOutput | BatchCompressOutput> => {
  const file = input.files[0]?.file

  return file && input.files.length === 1
    ? runEffect(
        processImageToolEffect({
          mode,
          file,
          format: input.format,
          quality: input.quality,
          vectorPreset: input.vectorPreset,
        }),
      )
    : runEffect(program(mode, input, run))
}
