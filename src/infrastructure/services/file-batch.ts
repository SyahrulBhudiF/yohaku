import { Effect, Result, Schema } from "effect"

import { FileBatchError } from "@/infrastructure/errors/file-batch"
import {
  FileBatchInputSchema,
  MAX_BATCH_BYTES,
  MAX_BATCH_FILES,
  type FileBatchEntry,
  type FileBatchOutput,
} from "@/libs/schemas/file-batch"
import { interruptOnAbort } from "@/libs/utils/abort-signal"
import { createZipWriter } from "@/libs/utils/zip"

export type FileBatchRunOptions = {
  readonly previous?: FileBatchOutput
  readonly onSettled?: (index: number, ok: boolean) => void
  readonly signal?: AbortSignal
}

export const processFileBatch = <E extends { readonly message: string }, R>(
  files: ReadonlyArray<File>,
  fileName: string,
  convert: (file: File) => Effect.Effect<{ readonly blob: Blob; readonly fileName: string }, E, R>,
  { previous, onSettled, signal }: FileBatchRunOptions = {},
) =>
  Effect.gen(function* () {
    const selected = yield* Schema.decodeEffect(FileBatchInputSchema)(files).pipe(
      Effect.mapError(
        () => new FileBatchError({ message: `Choose 2 to ${MAX_BATCH_FILES} files.` }),
      ),
    )
    const inputBytes = selected.reduce((total, file) => total + file.size, 0)

    if (inputBytes > MAX_BATCH_BYTES) {
      return yield* new FileBatchError({
        message: `Select at most ${MAX_BATCH_BYTES / 1024 / 1024} MB per batch.`,
      })
    }

    const retained = new Map(previous?.retryEntries?.map((entry) => [entry.index, entry]))
    const results = yield* Effect.forEach(
      selected,
      (file, index) => {
        const entry = retained.get(index)

        return entry
          ? Effect.succeed(Result.succeed(entry))
          : Effect.result(Effect.suspend(() => convert(file))).pipe(
              Effect.tap((result) =>
                Effect.sync(() => onSettled?.(index, Result.isSuccess(result))),
              ),
            )
      },
      { concurrency: 2 },
    )
    const failures: Array<FileBatchOutput["failures"][number]> = []
    const entries: FileBatchEntry[] = []
    const zip = createZipWriter()
    const names = new Set<string>()

    for (const [index, result] of results.entries()) {
      if (Result.isFailure(result)) {
        failures.push({ index, name: selected[index]!.name, message: result.failure.message })
        continue
      }

      const output = result.success

      entries.push({ index, blob: output.blob, fileName: output.fileName })
      const data = yield* Effect.tryPromise({
        try: () => output.blob.arrayBuffer(),
        catch: (cause) =>
          new FileBatchError({ message: "Could not read a converted file for the ZIP.", cause }),
      })
      const safe =
        output.fileName.replace(/[^\p{L}\p{N}\p{M}. _()-]/gu, "_").replace(/^\.+/, "_") || "file"
      const dot = safe.lastIndexOf(".")
      const stem = dot > 0 ? safe.slice(0, dot) : safe
      const extension = dot > 0 ? safe.slice(dot) : ""
      let name = safe
      let suffix = 2

      while (names.has(name.toLowerCase())) {
        name = `${stem}-${suffix++}${extension}`
      }

      names.add(name.toLowerCase())
      zip.add(name, new Uint8Array(data))
    }

    if (names.size === 0) {
      return yield* new FileBatchError({
        message: failures.map(({ name, message }) => `${name}: ${message}`).join("\n"),
        failures,
      })
    }

    const blob = zip.finish()

    if (zip.error()) {
      return yield* new FileBatchError({ message: "Could not create the ZIP." })
    }

    return {
      blob,
      fileName,
      inputBytes,
      outputBytes: blob.size,
      completed: names.size,
      failures,
      ...(failures.length > 0 ? { retryEntries: entries } : {}),
    } satisfies FileBatchOutput
  }).pipe(interruptOnAbort(signal))
