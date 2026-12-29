import { Effect, Schema } from "effect"

import { JsonCsvError } from "@/infrastructure/errors/json-csv"
import { fileBaseName } from "@/libs/utils/file"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import {
  JsonCsvOutputSchema,
  MAX_JSON_CSV_BYTES,
  type JsonCsvMode,
  type JsonCsvOutput,
} from "@/libs/schemas/json-csv"
import { csvToJson, jsonToCsv } from "./csv"

export interface ConvertJsonCsvInput {
  readonly file: File
  readonly mode: JsonCsvMode
}

const isJsonFile = (file: File) =>
  file.name.toLowerCase().endsWith(".json") || file.type === "application/json"

const isCsvFile = (file: File) =>
  file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv"

const validateFile = (file: File, mode: JsonCsvMode) =>
  Effect.gen(function* () {
    if (file.size === 0 || file.size > MAX_JSON_CSV_BYTES) {
      return yield* new JsonCsvError({
        message:
          file.size === 0
            ? "This file is empty."
            : `Files can be at most ${MAX_JSON_CSV_BYTES / 1024 / 1024} MB.`,
      })
    }

    if (mode === "json-to-csv" && !isJsonFile(file)) {
      return yield* new JsonCsvError({ message: "Choose a JSON file." })
    }

    if (mode === "csv-to-json" && !isCsvFile(file)) {
      return yield* new JsonCsvError({ message: "Choose a CSV file." })
    }
  })

const program = Effect.fn("JsonCsv.convert")(function* (input: ConvertJsonCsvInput) {
  yield* validateFile(input.file, input.mode)

  const source = yield* Effect.tryPromise({
    try: () => input.file.text(),
    catch: (cause) => new JsonCsvError({ message: "Could not read this file.", cause }),
  })
  const converted = yield* Effect.tryPromise({
    try: async () =>
      input.mode === "json-to-csv" ? await jsonToCsv(source) : await csvToJson(source),
    catch: (cause) =>
      cause instanceof JsonCsvError
        ? cause
        : new JsonCsvError({
            message:
              input.mode === "json-to-csv"
                ? "Could not convert this JSON into CSV."
                : "Could not convert this CSV into JSON.",
          }),
  })
  const isCsvOutput = input.mode === "json-to-csv"
  const mimeType = isCsvOutput ? "text/csv;charset=utf-8" : "application/json;charset=utf-8"
  const blob = new Blob([isCsvOutput ? `\uFEFF${converted.content}` : converted.content], {
    type: mimeType,
  })

  return yield* Schema.decodeEffect(JsonCsvOutputSchema)({
    blob,
    fileName: `${fileBaseName(input.file.name, "data")}.${isCsvOutput ? "csv" : "json"}`,
    mimeType,
    inputBytes: input.file.size,
    outputBytes: blob.size,
    rows: converted.rows,
    columns: converted.columns,
  }).pipe(Effect.mapError(() => new JsonCsvError({ message: "Could not prepare the result." })))
})

export const convertJsonCsv = (input: ConvertJsonCsvInput): Promise<JsonCsvOutput> =>
  runEffect(program(input))

export const convertJsonCsvBatch = (
  files: ReadonlyArray<File>,
  mode: JsonCsvMode,
  run?: FileBatchRunOptions,
) => runEffect(processFileBatch(files, `${mode}.zip`, (file) => program({ file, mode }), run))
