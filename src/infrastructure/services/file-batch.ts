import { Effect, Result, Schema } from "effect"

import { FileBatchError } from "@/infrastructure/errors/file-batch"
import {
  FileBatchInputSchema,
  MAX_BATCH_BYTES,
  MAX_BATCH_FILES,
  type FileBatchOutput,
} from "@/libs/schemas/file-batch"
import { createZipWriter } from "@/libs/utils/zip"

export const processFileBatch = <E extends { readonly message: string }, R>(
  files: ReadonlyArray<File>,
  fileName: string,
  convert: (file: File) => Effect.Effect<{ readonly blob: Blob; readonly fileName: string }, E, R>,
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

    const results = yield* Effect.forEach(selected, (file) => Effect.result(convert(file)), {
      concurrency: 2,
    })
    const failures: Array<FileBatchOutput["failures"][number]> = []
    const zip = createZipWriter()
    const names = new Set<string>()

    for (const [index, result] of results.entries()) {
      if (Result.isFailure(result)) {
        failures.push({ index, name: selected[index]!.name, message: result.failure.message })
        continue
      }

      const output = result.success
      const data = yield* Effect.tryPromise({
        try: () => output.blob.arrayBuffer(),
        catch: () =>
          new FileBatchError({ message: "Could not read a converted file for the ZIP." }),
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
    } satisfies FileBatchOutput
  })
