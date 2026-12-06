import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { FileDownIcon, FileUpIcon, Loader2Icon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { MarkdownEditor } from "@/features/document-tools/components/markdown-editor"
import { readMarkdownFile } from "@/features/document-tools/process"
import type { DocumentConversionStore } from "@/features/document-tools/conversion-result-store"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_MARKDOWN_CHARS,
  MarkdownFormSchema,
  type MarkdownFormValues,
} from "@/libs/schemas/document"
import type { DocumentConversionOutput } from "@/features/document-tools/types"
import { useLocale } from "@/libs/stores/locale"
import type { ConvertBatch } from "../use-file-batch"
import { FileDropzone } from "./file-dropzone"

interface MarkdownConverterPageProps extends DocumentConversionStore {
  readonly id: string
  readonly japanese: string
  readonly title: string
  readonly description: string
  readonly actionLabel: string
  readonly pendingLabel: string
  readonly convert: (input: MarkdownFormValues) => Promise<DocumentConversionOutput>
  readonly convertBatch: ConvertBatch
}

export function MarkdownConverterPage({
  id,
  japanese,
  title,
  description,
  actionLabel,
  pendingLabel,
  convert: convertMarkdown,
  convertBatch,
  result,
  setResult,
  clearResult,
}: MarkdownConverterPageProps) {
  const locale = useLocale((state) => state.locale)
  const isIndonesian = locale === "id"
  const convert = useMutation({ mutationFn: convertMarkdown, onSuccess: setResult })
  const readFile = useMutation({
    mutationFn: readMarkdownFile,
    onSuccess: (markdown) => {
      form.setFieldValue("markdown", markdown)
      clearResult()
      convert.reset()
    },
  })
  const form = useForm({
    defaultValues: { markdown: "" } as MarkdownFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(MarkdownFormSchema) },
    listeners: {
      onChange: () => {
        readFile.reset()
        clearResult()
        convert.reset()
      },
    },
    onSubmit: ({ value }) => {
      convert.mutate(value)
    },
  })
  const message = readFile.error?.message ?? convert.error?.message ?? null
  const markdown = form.state.values.markdown

  const handleFile = (file: File | undefined) => {
    if (file) readFile.mutate(file)
  }

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id={id} japanese={japanese}>
        <h1 className="text-3xl font-normal tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </ToolPageHeader>
      <FileDropzone
        accept=".md,.markdown,text/markdown"
        icon={FileUpIcon}
        helperText={
          isIndonesian
            ? "Satu file akan mengganti isi editor. Pilih beberapa file untuk mengonversinya ke satu ZIP."
            : "One file replaces the editor content. Select more to convert them to ZIP."
        }
        file={null}
        compact
        disabled={readFile.isPending || convert.isPending}
        onSelect={handleFile}
        onRemove={clearResult}
        convertBatch={convertBatch}
      />
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="markdown">
          {(field) => (
            <MarkdownEditor
              value={field.state.value}
              onChange={field.handleChange}
              disabled={readFile.isPending || convert.isPending}
            />
          )}
        </form.Field>
        <p id="markdown-length" className="text-xs text-muted-foreground">
          {markdown.length.toLocaleString(locale)} / {MAX_MARKDOWN_CHARS.toLocaleString(locale)}{" "}
          {isIndonesian ? "karakter" : "characters"}
        </p>
        {message && (
          <p
            role="alert"
            className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
          >
            <ProcessingErrorMessage>{message}</ProcessingErrorMessage>
          </p>
        )}
        <Button
          type="submit"
          className="self-end"
          disabled={
            convert.isPending ||
            readFile.isPending ||
            !markdown.trim() ||
            markdown.length > MAX_MARKDOWN_CHARS
          }
        >
          {convert.isPending ? <Loader2Icon className="animate-spin" /> : <FileDownIcon />}
          {convert.isPending ? pendingLabel : actionLabel}
        </Button>
      </form>
      {result && <ConversionResult {...result} />}
    </div>
  )
}
