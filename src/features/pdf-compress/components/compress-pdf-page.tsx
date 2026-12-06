import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { DownloadIcon, FileDownIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_PDF_BYTES, PdfUnlockFormSchema, type PdfUnlockFormValues } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { compressPdfBatch } from "../process"
import { useCompressPdf } from "../use-compress-pdf"

export function CompressPdfPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = useCompressPdf()
  const { file, result, compress } = model
  const passwordRequired = compress.error?._tag === "PdfPasswordError"
  const passwordLabel = id ? "Kata sandi PDF" : "PDF password"
  const action = id ? "Kompres PDF" : "Compress PDF"
  const pending = id ? "Mengompres PDF…" : "Compressing PDF…"
  const passwordForm = useForm({
    defaultValues: { password: "" } as PdfUnlockFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(PdfUnlockFormSchema) },
    onSubmit: ({ value }) => {
      if (file) {
        compress.mutate({ file, password: value.password })
      }
    },
  })
  const clear = () => {
    passwordForm.reset()
    model.clear()
  }
  const reduction = result ? result.inputBytes - result.outputBytes : 0
  const download = id ? "Unduh PDF hasil kompresi" : "Download optimized PDF"
  const maxMb = MAX_PDF_BYTES / 1024 / 1024
  const selectionErrors = id
    ? {
        format: "Pilih file PDF.",
        empty: "File PDF ini kosong.",
        size: `Ukuran PDF maksimal ${maxMb} MB.`,
      }
    : {
        format: "Choose a PDF file.",
        empty: "This PDF is empty.",
        size: `PDFs can be at most ${maxMb} MB.`,
      }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-compress" japanese="PDFを圧縮">
        <h1 className="text-3xl font-normal tracking-tight">{action}</h1>
        <p className="text-muted-foreground">
          {id
            ? "Perkecil ukuran PDF tanpa mengurangi kualitas. Pilih beberapa PDF untuk mengunduh hasilnya dalam satu ZIP."
            : "Reduce PDF size without losing quality. Select multiple PDFs to download the results in one ZIP."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="application/pdf,.pdf"
        file={file}
        icon={FileDownIcon}
        helperText={id ? `PDF, maks. ${maxMb} MB per file` : `PDF, up to ${maxMb} MB per file`}
        onSelect={model.selectFile}
        onRemove={clear}
        disabled={compress.isPending}
        convertBatch={compressPdfBatch}
        batchOptions={
          <p className="text-sm text-muted-foreground">
            {id
              ? "Kompres PDF yang dilindungi kata sandi satu per satu."
              : "Compress password-protected PDFs individually."}
          </p>
        }
      />
      <output className="sr-only">{compress.isPending ? pending : ""}</output>
      {(model.error || compress.error) && (
        <div className="flex flex-col gap-3 rounded-md bg-error-container p-3 text-on-error-container">
          <p id="pdf-compress-error" role="alert">
            {passwordRequired
              ? id
                ? "Masukkan kata sandi PDF yang benar untuk melanjutkan."
                : "Enter the correct PDF password to continue."
              : model.error
                ? selectionErrors[model.error]
                : compress.error && (
                    <ProcessingErrorMessage>{compress.error.message}</ProcessingErrorMessage>
                  )}
          </p>
          {passwordRequired && (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void passwordForm.handleSubmit()
              }}
            >
              <passwordForm.Field name="password">
                {(field) => (
                  <label className="flex flex-col gap-1 text-sm">
                    {passwordLabel}
                    <Input
                      ref={(node) => {
                        if (node && document.activeElement === document.body) node.focus()
                      }}
                      aria-describedby="pdf-compress-error"
                      type="password"
                      autoComplete="current-password"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      className="w-44 bg-surface text-foreground"
                    />
                  </label>
                )}
              </passwordForm.Field>
              <passwordForm.Subscribe selector={(state) => state.values.password}>
                {(password) => (
                  <Button type="submit" size="sm" disabled={!password || compress.isPending}>
                    {id ? "Buka dan kompres" : "Unlock and compress"}
                  </Button>
                )}
              </passwordForm.Subscribe>
            </form>
          )}
        </div>
      )}
      {file && !result && !passwordRequired && (
        <Button
          ref={(node) => {
            if (node && document.activeElement === document.body && !compress.isPending)
              node.focus()
          }}
          className="self-end"
          disabled={compress.isPending}
          onClick={() => compress.mutate({ file })}
        >
          <FileDownIcon aria-hidden="true" />
          {compress.isPending ? pending : action}
        </Button>
      )}
      {result && (
        <div className="rounded-xl bg-tertiary-container p-4 text-on-tertiary-container">
          <output className="block font-medium">
            {reduction > 0
              ? id
                ? `Ukuran berkurang ${formatBytes(reduction)}`
                : `Reduced by ${formatBytes(reduction)}`
              : id
                ? "PDF sudah optimal"
                : "Already optimized"}
          </output>
          <p className="mt-1 text-sm">
            {formatBytes(result.inputBytes)} → {formatBytes(result.outputBytes)} · {result.pages}{" "}
            {id ? "halaman" : result.pages === 1 ? "page" : "pages"}
          </p>
          <Button
            className="mt-3"
            render={
              <a
                href={result.url}
                download={result.fileName}
                aria-label={download}
                ref={(node) => {
                  if (node && document.activeElement === document.body) node.focus()
                }}
              />
            }
            nativeButton={false}
          >
            <DownloadIcon aria-hidden="true" />
            {download}
          </Button>
        </div>
      )}
    </div>
  )
}
