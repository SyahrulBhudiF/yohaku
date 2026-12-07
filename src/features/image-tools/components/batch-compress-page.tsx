import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { DownloadIcon, ImagesIcon, Trash2Icon } from "lucide-react"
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
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { BatchImageError } from "@/infrastructure/errors/image"
import {
  type BatchCompressInput,
  type BatchCompressOutput,
  BatchImageFormSchema,
  IMAGE_FORMATS,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  type BatchImageFormValues,
} from "@/libs/schemas/image"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { preloadImageCodec } from "@/libs/utils/image-codec"
import {
  compressImages,
  type BatchImageRetained,
  type BatchImageRunOptions,
} from "../batch-process"
import { useBatchCompressStore } from "../batch-store"
import { prepareImageFiles } from "../process"
import { useBatchCancel } from "../use-batch-cancel"
import { BatchImageGrid } from "./batch-image-grid"
import { BatchProgress } from "./batch-progress"
import { Dropzone } from "@/components/dropzone"

const isImageFormat = Schema.is(Schema.Literals(IMAGE_FORMATS))

const toChoice = (value: string | null): BatchImageFormValues["format"] =>
  value === "original" ? value : value !== null && isImageFormat(value) ? value : "original"

export function BatchCompressPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const { files, result, addFiles, removeFile, setResult, clearResult, reset } =
    useBatchCompressStore()
  const [error, setError] = useState<string | null>(null)
  const [settled, setSettled] = useState<Record<string, boolean>>({})
  const retained = useRef(new Map<string, BatchImageRetained>())
  const runCancel = useBatchCancel()
  const compress = useMutation<
    BatchCompressOutput,
    BatchImageError,
    { readonly input: BatchCompressInput; readonly run: BatchImageRunOptions }
  >({
    mutationFn: ({ input, run }) => compressImages(input, run),
    onSuccess: setResult,
    onSettled: () => runCancel.finish(),
  })
  const addFilesMutation = useMutation({ mutationFn: prepareImageFiles })
  const form = useForm({
    defaultValues: {
      format: "original",
      quality: 80,
    } as BatchImageFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(BatchImageFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        compress.reset()
        setError(null)
        retained.current.clear()
        setSettled({})
        runCancel.reset()
      },
    },
    onSubmit: ({ value }) => {
      if (files.length === 0) {
        return
      }

      runCompression(value)
    },
  })
  const totalBytes = files.reduce((total, file) => total + file.size, 0)
  const errorFailures = compress.error?.failures ?? []
  const failures = result?.failures ?? []
  const errorMessage =
    (runCancel.canceled
      ? null
      : compress.error && !compress.error.failures?.length
        ? compress.error.message
        : null) ??
    error ??
    addFilesMutation.error?.message
  const saved = result ? Math.round((1 - result.outputBytes / result.inputBytes) * 100) : 0
  const originalLabel = id ? "Pertahankan format asli" : "Keep original"
  const qualityLabel = id ? "Kualitas" : "Quality"
  const hint = id
    ? `PNG, JPEG, WebP, AVIF, HEIC, GIF, atau TIFF · maksimal ${MAX_IMAGE_FILES} gambar · total ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB`
    : `PNG, JPEG, WebP, AVIF, HEIC, GIF or TIFF · up to ${MAX_IMAGE_FILES} images · ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB total`

  const resetMutation = () => {
    compress.reset()
    addFilesMutation.reset()
    setError(null)
    retained.current.clear()
    setSettled({})
    runCancel.reset()
  }

  const runCompression = (values: BatchImageFormValues) => {
    setError(null)
    clearResult()
    const signal = runCancel.start()

    compress.mutate({
      input: { files, format: values.format, quality: values.quality },
      run: {
        ...(retained.current.size > 0 ? { retain: [...retained.current.values()] } : {}),
        signal,
        onPrepared: (entry) => retained.current.set(entry.id, entry),
        onSettled: (id, ok) => setSettled((current) => ({ ...current, [id]: ok })),
      },
    })
  }

  const handleFiles = (incoming: ReadonlyArray<File>) => {
    resetMutation()

    if (form.state.values.format !== "original") {
      preloadImageCodec(form.state.values.format)
    }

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
      <ToolPageHeader id="image-batch-compress" japanese="画像の一括圧縮">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Kompres gambar sekaligus" : "Batch compress images"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? `Kompres hingga ${MAX_IMAGE_FILES} gambar dengan setelan yang sama, lalu unduh hasilnya sebagai ZIP. Semua diproses di browser Anda.`
            : `Compress up to ${MAX_IMAGE_FILES} images with one set of settings and download them as a ZIP. Everything runs in your browser.`}
        </p>
      </ToolPageHeader>

      {files.length === 0 ? (
        <Dropzone
          multiple
          disabled={addFilesMutation.isPending}
          onFiles={handleFiles}
          hint={hint}
        />
      ) : (
        <Dropzone
          multiple
          compact
          disabled={compress.isPending || addFilesMutation.isPending}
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
          hint={hint}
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
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium">
              {files.length} {id ? "gambar" : files.length === 1 ? "image" : "images"}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {id
                ? `Total pilihan: ${formatBytes(totalBytes)}`
                : `${formatBytes(totalBytes)} selected`}
            </p>
          </div>

          <BatchImageGrid
            files={files}
            result={result}
            disabled={compress.isPending}
            onRemove={handleRemove}
          />

          {compress.isPending && <BatchProgress files={files} settled={settled} unit="images" />}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{id ? "Kompresi" : "Compression"}</CardTitle>
              <CardDescription>
                {id
                  ? "Setelan ini berlaku untuk semua gambar yang dipilih."
                  : "One setting applies to every image in this batch."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="batch-image-form"
                className="flex flex-col gap-6"
                onSubmit={(event) => {
                  event.preventDefault()
                  void form.handleSubmit()
                }}
              >
                <div className="grid gap-6 sm:grid-cols-2">
                  <form.Field name="format">
                    {(field) => (
                      <div className="flex flex-col gap-2">
                        <label htmlFor="batch-image-format" className="text-sm font-medium">
                          {id ? "Format hasil" : "Output format"}
                        </label>
                        <Select
                          value={field.state.value}
                          disabled={compress.isPending}
                          onValueChange={(value) => {
                            const format = toChoice(value)

                            field.handleChange(format)

                            if (format !== "original") {
                              preloadImageCodec(format)
                            }
                          }}
                        >
                          <SelectTrigger id="batch-image-format" className="w-full">
                            <SelectValue>
                              {field.state.value === "original"
                                ? originalLabel
                                : field.state.value.toUpperCase()}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="original">{originalLabel}</SelectItem>
                            {IMAGE_FORMATS.map((format) => (
                              <SelectItem key={format} value={format}>
                                {format.toUpperCase()}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </form.Field>

                  <form.Field name="quality">
                    {(field) => (
                      <div className="flex flex-col gap-4">
                        <span className="flex justify-between text-sm font-medium">
                          {qualityLabel}
                          <span className="text-muted-foreground tabular-nums">
                            {field.state.value}
                          </span>
                        </span>
                        <Slider
                          min={1}
                          max={100}
                          value={[field.state.value]}
                          disabled={compress.isPending}
                          aria-label={qualityLabel}
                          onValueChange={(value) =>
                            field.handleChange(
                              Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                            )
                          }
                        />
                      </div>
                    )}
                  </form.Field>
                </div>
                <p className="text-xs text-muted-foreground">
                  {id
                    ? "PNG dan TIFF tidak mengurangi kualitas gambar. Setelan kualitas menentukan tingkat kompresi JPEG, WebP, dan AVIF, serta palet warna GIF. Jika hasilnya lebih besar, file asli dipertahankan."
                    : "PNG and TIFF are lossless. Quality sets JPEG, WebP and AVIF strength and the GIF palette. A file is never replaced by a larger re-encode."}
                </p>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={handleReset} disabled={compress.isPending}>
              <Trash2Icon /> {id ? "Hapus semua" : "Clear"}
            </Button>
            {compress.isPending && (
              <Button variant="secondary" onClick={runCancel.cancel}>
                {id ? "Batalkan" : "Cancel"}
              </Button>
            )}
            {(failures.length > 0 || errorFailures.length > 0) && !compress.isPending && (
              <Button variant="secondary" onClick={() => runCompression(form.state.values)}>
                {id ? "Coba ulang gambar yang gagal" : "Retry failed images"}
              </Button>
            )}
            <Button
              type="button"
              onClick={() => void form.handleSubmit()}
              disabled={compress.isPending || addFilesMutation.isPending}
            >
              <ImagesIcon />
              {id
                ? `Kompres ${files.length} gambar`
                : `Compress ${files.length} ${files.length === 1 ? "image" : "images"}`}
            </Button>
          </div>

          {runCancel.canceled && !compress.isPending && (
            <output className="block text-sm text-muted-foreground">
              {id
                ? "Kompresi dibatalkan. Gambar tetap dipilih."
                : "Compression canceled. Your images are still selected."}
            </output>
          )}

          {result && (
            <section className="rounded-xl bg-tertiary-container p-4 text-on-tertiary-container">
              <p className="font-medium">{id ? "ZIP siap diunduh" : "ZIP ready"}</p>
              <p className="mt-1 text-sm">
                {result.items.length}{" "}
                {id ? "gambar" : result.items.length === 1 ? "image" : "images"} ·{" "}
                {formatBytes(result.inputBytes)} → {formatBytes(result.outputBytes)}
                {saved > 0
                  ? ` · ${saved}% ${id ? "lebih kecil" : "smaller"}`
                  : id
                    ? " · tidak ada file yang lebih kecil"
                    : " · no smaller files"}
              </p>
              <p className="mt-1 text-xs text-on-tertiary-container/80">
                ZIP {formatBytes(result.zipBytes)}
                {result.failures.length > 0
                  ? ` · ${result.failures.length} ${id ? "dilewati" : "skipped"}`
                  : ""}
              </p>
              {result.failures.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 text-xs">
                  {result.failures.map((failure) => (
                    <li key={failure.id}>
                      {failure.name}:{" "}
                      <ProcessingErrorMessage>{failure.message}</ProcessingErrorMessage>
                    </li>
                  ))}
                </ul>
              )}
              <Button
                className="mt-3"
                render={
                  <a
                    href={result.url}
                    download={result.fileName}
                    aria-label={`${id ? "Unduh" : "Download"} ${result.fileName}`}
                  />
                }
                nativeButton={false}
              >
                <DownloadIcon /> {id ? "Unduh" : "Download"} {result.fileName}
              </Button>
            </section>
          )}
        </>
      )}
    </div>
  )
}
