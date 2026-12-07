import { Effect, Schema } from "effect"

import { ExcelProcessingError } from "@/infrastructure/errors/excel"
import { runEffect } from "@/infrastructure/runtime"
import { processFileBatch, type FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import { ExcelPdfFormSchema, MAX_EXCEL_BYTES, type ExcelPdfFormValues } from "@/libs/schemas/excel"
import { convertXlsxToPdf } from "@/libs/utils/xlsx-pdf"
import { MarkdownFileReadError } from "@/infrastructure/errors/document-conversion"
import { MAX_MARKDOWN_FILE_BYTES } from "@/libs/schemas/document"
import { isExcelFile } from "./validation"

export interface ExcelToPdfInput extends ExcelPdfFormValues {
  readonly file: File
}

export interface ExcelToPdfOutput {
  readonly blob: Blob
  readonly fileName: string
  readonly bytes: number
  readonly inputBytes: number
}

const fileBaseName = (name: string) => name.replace(/\.[^./\\]+$/, "") || "workbook"

const program = (input: ExcelToPdfInput) =>
  Effect.gen(function* () {
    if (!isExcelFile(input.file)) {
      return yield* new ExcelProcessingError({ message: "Choose an .xlsx or .xlsm workbook." })
    }

    if (input.file.size > MAX_EXCEL_BYTES) {
      return yield* new ExcelProcessingError({
        message: `Workbooks can be at most ${MAX_EXCEL_BYTES / 1024 / 1024} MB.`,
      })
    }

    const bytes = new Uint8Array(
      yield* Effect.tryPromise({
        try: () => input.file.arrayBuffer(),
        catch: () => new ExcelProcessingError({ message: "Could not read this workbook." }),
      }),
    )
    const data = yield* convertXlsxToPdf(bytes, input.pageSize, input.orientation)

    return {
      blob: new Blob([data], { type: "application/pdf" }),
      fileName: `${fileBaseName(input.file.name)}.pdf`,
      bytes: data.byteLength,
      inputBytes: input.file.size,
    }
  })

export const processExcelToPdf = (input: ExcelToPdfInput): Promise<ExcelToPdfOutput> =>
  runEffect(program(input))

export const processExcelToPdfBatch = (
  files: ReadonlyArray<File>,
  options: ExcelPdfFormValues,
  run?: FileBatchRunOptions,
) =>
  runEffect(
    Schema.decodeEffect(ExcelPdfFormSchema)(options).pipe(
      Effect.mapError(() => new ExcelProcessingError({ message: "Choose a valid PDF layout." })),
      Effect.flatMap((layout) =>
        processFileBatch(files, "excel-to-pdf.zip", (file) => program({ ...layout, file }), run),
      ),
    ),
  )

export const readMarkdownFileEffect = (file: File) =>
  Effect.gen(function* () {
    if (!/\.(md|markdown)$/i.test(file.name)) {
      return yield* new MarkdownFileReadError({ message: "Choose a .md or .markdown file." })
    }

    if (file.size > MAX_MARKDOWN_FILE_BYTES) {
      return yield* new MarkdownFileReadError({
        message: `Markdown files can be up to ${MAX_MARKDOWN_FILE_BYTES / 1024 / 1024} MB.`,
      })
    }

    return yield* Effect.tryPromise({
      try: () => file.text(),
      catch: () => new MarkdownFileReadError({ message: "Could not read this Markdown file." }),
    })
  })

export const readMarkdownFile = (file: File) => runEffect(readMarkdownFileEffect(file))
