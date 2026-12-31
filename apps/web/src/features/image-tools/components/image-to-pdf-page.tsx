import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { DownloadIcon, FilePlus2Icon, Loader2Icon, Trash2Icon } from "lucide-react"
import { useRef, useState } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { DownloadButton } from "@/features/tools/components/download-button"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { PdfProcessingError } from "@/infrastructure/errors/pdf"
import { MAX_IMAGE_BYTES } from "@/libs/schemas/image"
import {
  ImagePdfFormSchema,
  type ImagePdfFormValues,
  type ImagePdfMode,
  type ImagePdfPageSize,
} from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { preloadImageCodec } from "@/libs/utils/image-codec"
import { formatBytes } from "@/libs/utils/format"
import {
  processImagesToPdf,
  type ImageToPdfInput,
  type ImageToPdfOutput,
  type ImagePdfRetained,
  type ImagePdfRunOptions,
} from "../image-to-pdf"
import { prepareImageFiles } from "../process"
import { useImageToPdfStore, type ImagePdfFileEntry } from "../store"
import { useBatchCancel } from "../use-batch-cancel"
import { Dropzone } from "@/components/dropzone"
import { ImageGrid } from "./image-grid"
import { BatchProgress } from "./batch-progress"

export function ImageToPdfPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const modeLabel = {
    one: id ? "Satu PDF" : "One PDF",
    separate: id ? "Satu PDF per gambar" : "One PDF per image",
  }
  const pageSizeLabel = {
    fit: id ? "Ikuti ukuran gambar" : "Fit image",
    a4: id ? "Halaman A4" : "A4 page",
  }
  const qualityLabel = id ? "Kualitas konversi" : "Re-encode quality"
  const { files, result, addFiles, removeFile, setFiles, setResult, clearResult, reset } =
    useImageToPdfStore()
  const runCancel = useBatchCancel()
  const createPdf = useMutation<
    ImageToPdfOutput,
    PdfProcessingError,
    { readonly input: ImageToPdfInput; readonly run: ImagePdfRunOptions }
  >({
    mutationFn: ({ input, run }) => processImagesToPdf(input, run),
    onSuccess: setResult,
    onSettled: () => runCancel.finish(),
  })
  const addFilesMutation = useMutation({ mutationFn: prepareImageFiles })
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState<Record<string, boolean>>({})
  const [started, setStarted] = useState<Record<string, boolean>>({})
  const retained = useRef(new Map<string, ImagePdfRetained>())
  const form = useForm({
    defaultValues: {
      mode: "one",
      pageSize: "fit",
      quality: 90,
    } as ImagePdfFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(ImagePdfFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        createPdf.reset()
        setError(null)
        retained.current.clear()
        setSettled({})
        setStarted({})
      },
    },
    onSubmit: ({ value }) => {
      if (files.length === 0) {
        return
      }

      runConversion(value)
    },
  })
  const values = form.state.values
  const totalBytes = files.reduce((total, file) => total + file.size, 0)
  const outputCount = values.mode === "one" ? 1 : files.length
  const errorFailures = runCancel.canceled ? [] : (createPdf.error?.failures ?? [])
  const resultFailures = result?.failures ?? []
  const errorMessage =
    error ??
    addFilesMutation.error?.message ??
    (createPdf.error && !createPdf.error.failures?.length && !runCancel.canceled
      ? createPdf.error.message
      : null)

  const resetMutation = () => {
    createPdf.reset()
    addFilesMutation.reset()
    setError(null)
    retained.current.clear()
    setSettled({})
    setStarted({})
    runCancel.reset()
  }

  const runConversion = (values: ImagePdfFormValues) => {
    setError(null)
    clearResult()
    const signal = runCancel.start()

    setStarted({})
    setSettled((current) => Object.fromEntries(Object.entries(current).filter(([, ok]) => ok)))
    createPdf.mutate({
      input: { files, mode: values.mode, pageSize: values.pageSize, quality: values.quality },
      run: {
        ...(retained.current.size > 0 ? { retain: [...retained.current.values()] } : {}),
        signal,
        onStart: (id) => setStarted((current) => ({ ...current, [id]: true })),
        onPrepared: (entry) => retained.current.set(entry.id, entry),
        onSettled: (id, ok) => setSettled((current) => ({ ...current, [id]: ok })),
      },
    })
  }

  const handleFiles = (incoming: ReadonlyArray<File>) => {
    preloadImageCodec("png")
    resetMutation()
    addFilesMutation.mutate(
      { files: incoming, existingFileCount: files.length, existingTotalBytes: totalBytes },
      {
        onSuccess: (batch) => {
          if (batch.accepted.length > 0) {
            addFiles(batch.accepted)
          }

          if (batch.errors.length > 0) {
            setError(batch.errors[0] ?? null)
          }
        },
      },
    )
  }

  const handleReorder = (next: ReadonlyArray<ImagePdfFileEntry>) => {
    resetMutation()
    setFiles(next)
  }

  const handleRemove = (id: string) => {
    resetMutation()
    removeFile(id)
  }

  const handleReset = () => {
    resetMutation()
    form.reset()
    reset()
  }

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <ToolPageHeader id="image-to-pdf" japanese="画像からPDFへ">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Gambar ke PDF" : "Image to PDF"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Gabungkan gambar menjadi satu PDF atau buat satu PDF per gambar. Geser kartu untuk mengatur urutannya. Semua diproses di browser Anda."
            : "Combine images into one PDF, or make one PDF per image. Drag the cards to set the order. Everything runs in your browser."}
        </p>
      </ToolPageHeader>

      {files.length === 0 ? (
        <Dropzone
          multiple
          disabled={createPdf.isPending || addFilesMutation.isPending}
          onFiles={handleFiles}
        />
      ) : (
        <Dropzone
          multiple
          compact
          disabled={createPdf.isPending || addFilesMutation.isPending}
          onFiles={handleFiles}
          label={
            id
              ? addFilesMutation.isPending
                ? "Membaca gambar…"
                : "Tambah gambar"
              : addFilesMutation.isPending
                ? "Reading images…"
                : "Add more images"
          }
          hint={
            id
              ? `PNG, JPEG, WebP, AVIF, HEIC, GIF, atau TIFF · maksimal ${MAX_IMAGE_BYTES / 1024 / 1024} MB per gambar`
              : `PNG, JPEG, WebP, AVIF, HEIC, GIF or TIFF · up to ${MAX_IMAGE_BYTES / 1024 / 1024} MB each`
          }
        />
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
        </p>
      )}

      {errorFailures.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ul className="flex flex-col gap-1">
            {errorFailures.map((failure) => (
              <li key={failure.id} className="break-words">
                {failure.name}: <ProcessingErrorMessage>{failure.message}</ProcessingErrorMessage>
              </li>
            ))}
          </ul>
        </div>
      )}

      {files.length > 0 && (
        <>
          <ImageGrid
            files={files}
            disabled={createPdf.isPending}
            onReorder={handleReorder}
            onRemove={handleRemove}
          />

          {createPdf.isPending && (
            <BatchProgress files={files} settled={settled} started={started} unit="images" />
          )}

          <form
            id="image-to-pdf-form"
            className="flex flex-col gap-6"
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
          >
            <div className="grid gap-6 sm:grid-cols-2">
              <form.Field name="mode">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="image-pdf-mode" className="text-sm font-medium">
                      {id ? "Hasil" : "Output"}
                    </label>
                    <Select
                      value={field.state.value}
                      onValueChange={(value) => field.handleChange(value as ImagePdfMode)}
                    >
                      <SelectTrigger id="image-pdf-mode" className="w-full">
                        <SelectValue>{modeLabel[field.state.value]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="one">{modeLabel.one}</SelectItem>
                        <SelectItem value="separate">{modeLabel.separate}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </form.Field>

              <form.Field name="pageSize">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="image-pdf-page-size" className="text-sm font-medium">
                      {id ? "Ukuran halaman" : "Page size"}
                    </label>
                    <Select
                      value={field.state.value}
                      onValueChange={(value) => field.handleChange(value as ImagePdfPageSize)}
                    >
                      <SelectTrigger id="image-pdf-page-size" className="w-full">
                        <SelectValue>{pageSizeLabel[field.state.value]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fit">{pageSizeLabel.fit}</SelectItem>
                        <SelectItem value="a4">{pageSizeLabel.a4}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </form.Field>
            </div>

            <form.Field name="quality">
              {(field) => (
                <div className="flex flex-col gap-4">
                  <span className="flex justify-between text-sm font-medium">
                    {qualityLabel}
                    <span className="text-muted-foreground tabular-nums">{field.state.value}</span>
                  </span>
                  <Slider
                    min={1}
                    max={100}
                    value={[field.state.value]}
                    aria-label={qualityLabel}
                    onValueChange={(value) =>
                      field.handleChange(
                        Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                      )
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    {id
                      ? "JPEG yang tidak perlu diputar dan gambar PNG dimasukkan tanpa perubahan. Setelan kualitas hanya berlaku saat JPEG perlu diputar atau format lain dikonversi."
                      : "Upright JPEGs and PNGs are embedded as-is. Quality applies when a JPEG must be rotated or another format is converted."}
                  </p>
                  {field.state.meta.errors.length > 0 && (
                    <p role="alert" className="text-sm text-error">
                      {id
                        ? "Kualitas harus berupa bilangan bulat antara 1 dan 100."
                        : "Quality must be a whole number from 1 to 100."}
                    </p>
                  )}
                </div>
              )}
            </form.Field>
          </form>

          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <FilePlus2Icon className="size-4" />
              {files.length} {id ? "gambar" : files.length === 1 ? "image" : "images"} ·{" "}
              {formatBytes(totalBytes)}
            </span>
            <span className="ml-auto text-xs text-muted-foreground">
              {outputCount === 1
                ? id
                  ? "Diunduh sebagai satu PDF"
                  : "Downloads as one PDF"
                : id
                  ? `Diunduh sebagai ZIP berisi ${outputCount} PDF`
                  : `Downloads as a ZIP of ${outputCount} PDFs`}
            </span>
          </div>

          {result && (
            <Card size="sm" className="bg-tertiary-container text-on-tertiary-container">
              <CardHeader>
                <CardTitle className="text-base">
                  {id
                    ? result.pdfs === 1
                      ? "PDF siap diunduh"
                      : `${result.pdfs} PDF siap diunduh`
                    : result.pdfs === 1
                      ? "PDF ready"
                      : `${result.pdfs} PDFs ready`}
                </CardTitle>
                <CardDescription className="text-on-tertiary-container/80">
                  {formatBytes(result.inputBytes)} → {formatBytes(result.bytes)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {resultFailures.length > 0 && (
                  <ul
                    className="mb-3 flex flex-col gap-1 text-sm"
                    aria-label={id ? "Gambar yang dilewati" : "Skipped images"}
                  >
                    {resultFailures.map((failure) => (
                      <li key={failure.id} className="break-words">
                        {failure.name}:{" "}
                        <ProcessingErrorMessage>{failure.message}</ProcessingErrorMessage>
                      </li>
                    ))}
                  </ul>
                )}
                <DownloadButton
                  url={result.url}
                  fileName={result.fileName}
                  label={`${id ? "Unduh" : "Download"} ${result.fileName}`}
                  className="self-start"
                >
                  <DownloadIcon /> {id ? "Unduh" : "Download"} {result.fileName}
                </DownloadButton>
              </CardContent>
            </Card>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={handleReset} disabled={createPdf.isPending}>
              <Trash2Icon /> {id ? "Hapus semua" : "Clear all"}
            </Button>
            {createPdf.isPending && (
              <Button variant="secondary" onClick={runCancel.cancel}>
                {id ? "Batalkan" : "Cancel"}
              </Button>
            )}
            {(errorFailures.length > 0 || resultFailures.length > 0) && !createPdf.isPending && (
              <Button variant="secondary" onClick={() => runConversion(form.state.values)}>
                {id ? "Coba ulang gambar yang gagal" : "Retry failed images"}
              </Button>
            )}
            <Button type="submit" form="image-to-pdf-form" disabled={createPdf.isPending}>
              {createPdf.isPending && <Loader2Icon className="animate-spin" />}
              {createPdf.isPending
                ? id
                  ? "Membuat PDF…"
                  : "Creating…"
                : outputCount === 1
                  ? id
                    ? "Buat PDF"
                    : "Create PDF"
                  : id
                    ? `Buat ${outputCount} PDF`
                    : `Create ${outputCount} PDFs`}
            </Button>
          </div>

          {runCancel.canceled && !createPdf.isPending && (
            <output className="block text-sm text-muted-foreground">
              {id
                ? "Pembuatan PDF dibatalkan. Gambar tetap dipilih."
                : "PDF creation canceled. Your images are still selected."}
            </output>
          )}
        </>
      )}
    </div>
  )
}
