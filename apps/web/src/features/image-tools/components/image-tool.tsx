import { useForm, useStore as useFormStore } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { ArrowRightIcon, DownloadIcon, Loader2Icon, XIcon } from "lucide-react"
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
import { acceptFor } from "@/features/tools/file-routing"
import { useFileRouting } from "@/features/tools/use-file-routing"
import { BatchImageError, ImageProcessingError } from "@/infrastructure/errors/image"
import {
  IMAGE_FORMATS,
  ImageToolFormSchema,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  MAX_VECTOR_SIDE,
  VectorPresetSchema,
  type BatchCompressOutput,
  type BatchConvertInput,
  type ImageToolFormValues,
} from "@/libs/schemas/image"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { isPreviewableImageMime } from "@/libs/utils/image-preview"
import {
  processImageSelection,
  type BatchImageRetained,
  type BatchImageRunOptions,
} from "../batch-process"
import type { ImageToolStore } from "../batch-store"
import {
  prepareImageFiles,
  preloadImageToolFormat,
  type ImageToolMode,
  type ProcessImageOutput,
} from "../process"
import { useImagePreview } from "../use-image-preview"
import { useBatchCancel } from "../use-batch-cancel"
import { Dropzone } from "@/components/dropzone"
import { BatchImageGrid } from "./batch-image-grid"
import { BatchProgress } from "./batch-progress"

interface ImageToolProps {
  readonly mode: ImageToolMode
  readonly useStore: ImageToolStore
  readonly title: string
  readonly description: string
  readonly allowOriginalFormat: boolean
  readonly allowSvg?: boolean
  readonly actionLabel: string
}

const isImageFormat = Schema.is(Schema.Literals(IMAGE_FORMATS))
const isVectorPreset = Schema.is(VectorPresetSchema)

const toChoice = (value: string | null): ImageToolFormValues["format"] | null => {
  if (value === "original" || value === "svg") {
    return value
  }

  return value !== null && isImageFormat(value) ? value : null
}

const toVectorPreset = (value: string | null): ImageToolFormValues["vectorPreset"] | null =>
  value !== null && isVectorPreset(value) ? value : null

const vectorPresetLabel = (preset: ImageToolFormValues["vectorPreset"], id: boolean) => {
  if (preset === "high") return id ? "Tinggi" : "High"
  if (preset === "balanced") return id ? "Seimbang" : "Balanced"

  return id ? "Garis" : "Line"
}

const vectorPresetDescription = (preset: ImageToolFormValues["vectorPreset"], id: boolean) => {
  if (preset === "high") {
    return id
      ? `Detail tinggi hingga ${MAX_VECTOR_SIDE} px untuk foto dan karya rumit.`
      : `High detail up to ${MAX_VECTOR_SIDE} px for photos and complex artwork.`
  }

  if (preset === "balanced") {
    return id
      ? "Berkas lebih kecil untuk ikon dan ilustrasi."
      : "Smaller files for icons and illustrations."
  }

  return id
    ? "Dua warna dengan sudut tajam untuk seni garis dan logo sederhana."
    : "Two colors with sharp corners for line art and simple logos."
}

function ResultPreview({
  url,
  mimeType,
  fileName,
}: {
  readonly url: string
  readonly mimeType: string
  readonly fileName: string
}) {
  const id = useLocale((state) => state.locale) === "id"
  const [failed, setFailed] = useState(false)

  if (!isPreviewableImageMime(mimeType) || failed) {
    return (
      <p className="text-sm">
        {id
          ? failed
            ? "Browser tidak dapat menampilkan pratinjau hasil ini. Unduh file untuk membukanya."
            : "Pratinjau tidak tersedia untuk format ini. Unduh file untuk membukanya."
          : failed
            ? "This result could not be previewed in your browser. Download it to view the file."
            : "This format has no browser preview. Download the file to view it."}
      </p>
    )
  }

  return (
    <img
      src={url}
      alt={id ? `Pratinjau hasil ${fileName}` : `Result preview of ${fileName}`}
      className="max-h-72 w-full rounded-md bg-surface-container object-contain"
      onError={() => setFailed(true)}
    />
  )
}

export function ImageTool({
  mode,
  useStore,
  title,
  description,
  allowOriginalFormat,
  allowSvg = false,
  actionLabel,
}: ImageToolProps) {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const { files, result, addFiles, removeFile, reset, setResult, clearResult } = useStore()
  const single = files.length === 1 ? files[0] : undefined
  const batchResult = result && "zipBytes" in result ? result : null
  const imageResult = result && "mimeType" in result ? result : null
  const preview = useImagePreview(single?.file ?? null, single?.previewUrl ?? null)
  const prepare = useMutation({ mutationFn: prepareImageFiles })
  const [settled, setSettled] = useState<Record<string, boolean>>({})
  const [started, setStarted] = useState<Record<string, boolean>>({})
  const retained = useRef(new Map<string, BatchImageRetained>())
  const runCancel = useBatchCancel()
  const mutation = useMutation<
    ProcessImageOutput | BatchCompressOutput,
    BatchImageError | ImageProcessingError,
    { readonly input: BatchConvertInput; readonly run: BatchImageRunOptions }
  >({
    mutationFn: ({ input, run }) => processImageSelection(mode, input, run),
    onSuccess: (output, input) => {
      if (useStore.getState().files === input.input.files) {
        setResult(output)
      }
    },
    onSettled: () => runCancel.finish(),
  })
  const form = useForm({
    defaultValues: {
      format: allowOriginalFormat ? "original" : "webp",
      quality: 80,
      vectorPreset: "high",
    } as ImageToolFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(ImageToolFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        mutation.reset()
        retained.current.clear()
        setSettled({})
        setStarted({})
        runCancel.reset()
      },
    },
    onSubmit: ({ value }) => {
      if (files.length === 0) {
        return
      }

      clearResult()
      runSelection(value)
    },
  })
  const format = useFormStore(form.store, (state) => state.values.format)
  const busy = prepare.isPending || mutation.isPending
  const batchHint = id
    ? `PNG, JPEG, WebP, AVIF, HEIC, GIF, atau TIFF · maksimal ${MAX_IMAGE_FILES} gambar · total ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB`
    : `PNG, JPEG, WebP, AVIF, HEIC, GIF or TIFF · up to ${MAX_IMAGE_FILES} images · ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB total`
  const originalLabel = id ? "Pertahankan format asli" : "Keep original"
  const qualityLabel = id ? "Kualitas" : "Quality"
  const handleFiles = (incoming: ReadonlyArray<File>) => {
    mutation.reset()
    retained.current.clear()
    setSettled({})
    setStarted({})
    runCancel.reset()
    preloadImageToolFormat(format)

    prepare.mutate(
      {
        files: incoming,
        existingFileCount: files.length,
        existingTotalBytes: files.reduce((total, entry) => total + entry.size, 0),
      },
      {
        onSuccess: ({ accepted }) => {
          if (accepted.length > 0) addFiles(accepted)
        },
      },
    )
  }

  const selection = useFileRouting(
    mode === "convert" ? { path: "/image/convert" } : undefined,
    handleFiles,
  )
  const saved = imageResult
    ? Math.round((1 - imageResult.resultBytes / imageResult.originalBytes) * 100)
    : 0
  const sizeLabel =
    imageResult?.mimeType === "image/svg+xml"
      ? "SVG"
      : saved > 0
        ? id
          ? `${saved}% lebih kecil`
          : `${saved}% smaller`
        : saved === 0
          ? mode === "compress"
            ? id
              ? "Sudah optimal"
              : "Already optimized"
            : id
              ? "Ukuran sama"
              : "Same size"
          : id
            ? `${-saved}% lebih besar`
            : `${-saved}% larger`
  const errorFailures =
    mutation.error && "failures" in mutation.error ? (mutation.error.failures ?? []) : []
  const error =
    selection.error ??
    (runCancel.canceled
      ? null
      : mutation.error && errorFailures.length === 0
        ? mutation.error.message
        : null) ??
    prepare.error?.message ??
    prepare.data?.errors[0]
  const handleReset = () => {
    mutation.reset()
    prepare.reset()
    retained.current.clear()
    setSettled({})
    setStarted({})
    runCancel.reset()
    reset()
  }

  const runSelection = (values: ImageToolFormValues) => {
    clearResult()
    const signal = runCancel.start()

    setStarted({})
    setSettled((current) => Object.fromEntries(Object.entries(current).filter(([, ok]) => ok)))
    mutation.mutate({
      input: { files, ...values },
      run: {
        ...(retained.current.size > 0 ? { retain: [...retained.current.values()] } : {}),
        signal,
        onStart: (id) => setStarted((current) => ({ ...current, [id]: true })),
        onPrepared: (entry) => retained.current.set(entry.id, entry),
        onSettled: (id, ok) => setSettled((current) => ({ ...current, [id]: ok })),
      },
    })
  }

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader
        id={mode === "convert" ? "image-convert" : "image-compress"}
        japanese={mode === "convert" ? "画像変換" : "画像圧縮"}
      >
        <h1 className="text-3xl font-normal tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </ToolPageHeader>

      <Dropzone
        multiple
        compact={files.length > 0}
        disabled={busy}
        {...(mode === "convert" ? { accept: acceptFor("/image/convert") } : {})}
        onFiles={selection.onFiles}
        {...(prepare.isPending
          ? { label: id ? "Membaca gambar…" : "Reading images…" }
          : files.length > 0
            ? { label: id ? "Tambah gambar" : "Add more images" }
            : {})}
        hint={
          mode === "convert"
            ? `${id ? "SVG terdeteksi otomatis" : "SVG detected automatically"} · ${batchHint}`
            : batchHint
        }
      />

      {error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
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

      {files.length > 1 && (
        <BatchImageGrid
          files={files}
          result={batchResult}
          mode={mode}
          disabled={busy}
          onRemove={(id) => {
            mutation.reset()
            prepare.reset()
            retained.current.clear()
            setSettled({})
            setStarted({})
            runCancel.reset()
            removeFile(id)
          }}
        />
      )}

      {mutation.isPending && files.length > 1 && (
        <BatchProgress files={files} settled={settled} started={started} unit="images" />
      )}

      {files.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="truncate text-base">
              {single?.name ?? `${files.length} ${id ? "gambar" : "images"}`}
            </CardTitle>
            <CardDescription>
              {single
                ? formatBytes(single.size)
                : id
                  ? "Pakai satu format hasil untuk semua gambar. Unduh hasilnya sebagai ZIP."
                  : "One output format for all images. Download results as a ZIP."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {preview.url ? (
              <img
                src={preview.url}
                alt={id ? "Pratinjau file yang dipilih" : "Selected file preview"}
                className="max-h-72 w-full rounded-md bg-surface-container object-contain"
              />
            ) : preview.isPending ? (
              <p className="text-sm text-muted-foreground">
                {id ? "Menyiapkan pratinjau HEIC…" : "Preparing HEIC preview…"}
              </p>
            ) : preview.error ? (
              <p className="text-sm text-muted-foreground">
                {id
                  ? "Pratinjau tidak tersedia, tetapi gambar tetap bisa dikonversi."
                  : "Preview unavailable; conversion still works."}
              </p>
            ) : null}

            <form
              id="image-tool-form"
              className="grid gap-6 sm:grid-cols-2"
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <form.Field name="format">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="image-tool-format" className="text-sm font-medium">
                      {id ? "Format hasil" : "Output format"}
                    </label>
                    <Select
                      value={field.state.value}
                      disabled={busy}
                      onValueChange={(value) => {
                        const choice = toChoice(value) ?? "webp"

                        field.handleChange(choice)
                        preloadImageToolFormat(choice)
                      }}
                    >
                      <SelectTrigger id="image-tool-format" className="w-full">
                        <SelectValue>
                          {field.state.value === "original"
                            ? originalLabel
                            : field.state.value.toUpperCase()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {allowOriginalFormat && (
                          <SelectItem value="original">{originalLabel}</SelectItem>
                        )}
                        {allowSvg && <SelectItem value="svg">SVG</SelectItem>}
                        {IMAGE_FORMATS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {item.toUpperCase()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </form.Field>

              {format === "svg" ? (
                <form.Field name="vectorPreset">
                  {(field) => (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="image-tool-vector-preset" className="text-sm font-medium">
                        {id ? "Preset penelusuran" : "Tracing preset"}
                      </label>
                      <Select
                        value={field.state.value}
                        disabled={busy}
                        onValueChange={(value) => {
                          const preset = toVectorPreset(value) ?? "high"

                          field.handleChange(preset)
                        }}
                      >
                        <SelectTrigger id="image-tool-vector-preset" className="w-full">
                          <SelectValue>{vectorPresetLabel(field.state.value, id)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="high">{vectorPresetLabel("high", id)}</SelectItem>
                          <SelectItem value="balanced">
                            {vectorPresetLabel("balanced", id)}
                          </SelectItem>
                          <SelectItem value="line">{vectorPresetLabel("line", id)}</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        {vectorPresetDescription(field.state.value, id)}
                      </p>
                    </div>
                  )}
                </form.Field>
              ) : (
                <form.Field name="quality">
                  {(field) => (
                    <div className="flex flex-col gap-4">
                      <span className="flex justify-between text-sm font-medium">
                        {qualityLabel}{" "}
                        <span className="text-muted-foreground tabular-nums">
                          {field.state.value}
                        </span>
                      </span>
                      <Slider
                        min={1}
                        max={100}
                        value={[field.state.value]}
                        disabled={busy}
                        aria-label={qualityLabel}
                        aria-invalid={field.state.meta.errors.length > 0}
                        aria-describedby={
                          field.state.meta.errors.length > 0
                            ? "image-tool-quality-error"
                            : undefined
                        }
                        onValueChange={(value) =>
                          field.handleChange(
                            Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                          )
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        {id
                          ? "PNG dan TIFF tidak mengurangi kualitas gambar. Setelan kualitas menentukan tingkat kompresi JPEG, WebP, dan AVIF, serta palet warna GIF. Animasi tetap utuh jika hasilnya dalam format GIF atau WebP."
                          : "PNG and TIFF are lossless. Quality sets JPEG, WebP and AVIF strength and the GIF palette. Animated GIFs and WebPs keep their frames when the output is GIF or WebP."}
                      </p>
                      {field.state.meta.errors.length > 0 && (
                        <p
                          id="image-tool-quality-error"
                          role="alert"
                          className="text-sm text-error"
                        >
                          {id
                            ? "Kualitas harus berupa bilangan bulat antara 1 dan 100."
                            : "Quality must be a whole number from 1 to 100."}
                        </p>
                      )}
                    </div>
                  )}
                </form.Field>
              )}
            </form>

            {result && (
              <div className="flex flex-col gap-3 rounded-lg bg-tertiary-container p-4 text-on-tertiary-container">
                {imageResult && (
                  <>
                    <span className="text-sm font-medium">
                      {id ? "Pratinjau hasil" : "Result preview"}
                    </span>
                    <ResultPreview key={imageResult.url} {...imageResult} />
                    <div className="flex items-center gap-3 text-sm">
                      <span className="tabular-nums">{formatBytes(imageResult.originalBytes)}</span>
                      <ArrowRightIcon className="size-4" />
                      <span className="font-medium tabular-nums">
                        {formatBytes(imageResult.resultBytes)}
                      </span>
                      <span className="ml-auto font-medium">{sizeLabel}</span>
                    </div>
                  </>
                )}
                {batchResult && (
                  <>
                    <output className="text-sm font-medium">
                      {id
                        ? `ZIP siap diunduh · ${batchResult.items.length} gambar ${mode === "compress" ? "dikompres" : "dikonversi"}`
                        : `ZIP ready · ${batchResult.items.length} ${mode === "compress" ? "compressed" : "converted"}`}{" "}
                      · {formatBytes(batchResult.zipBytes)}
                    </output>
                    {batchResult.failures.length > 0 && (
                      <ul
                        className="flex flex-col gap-1 text-sm"
                        aria-label={id ? "Gambar yang dilewati" : "Skipped images"}
                      >
                        {batchResult.failures.map(({ id, name, message }) => (
                          <li key={id}>
                            {name}: <ProcessingErrorMessage>{message}</ProcessingErrorMessage>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                <DownloadButton
                  url={result.url}
                  fileName={result.fileName}
                  label={`${id ? "Unduh" : "Download"} ${result.fileName}`}
                  className="self-start"
                >
                  <DownloadIcon /> {id ? "Unduh" : "Download"}{" "}
                  {batchResult ? "ZIP" : result.fileName}
                </DownloadButton>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={handleReset} disabled={busy}>
                <XIcon /> {id ? (single ? "Hapus" : "Hapus semua") : single ? "Remove" : "Clear"}
              </Button>
              {mutation.isPending && (
                <Button variant="secondary" onClick={runCancel.cancel}>
                  {id ? "Batalkan" : "Cancel"}
                </Button>
              )}
              {((batchResult && batchResult.failures.length > 0) || errorFailures.length > 0) &&
                !busy && (
                  <Button variant="secondary" onClick={() => runSelection(form.state.values)}>
                    {id ? "Coba ulang gambar yang gagal" : "Retry failed images"}
                  </Button>
                )}
              <Button type="submit" form="image-tool-form" disabled={busy}>
                {mutation.isPending && <Loader2Icon className="animate-spin" />}
                {mutation.isPending
                  ? id
                    ? "Memproses…"
                    : "Working…"
                  : single
                    ? actionLabel
                    : `${actionLabel} ${files.length} ${id ? "gambar" : "images"}`}
              </Button>
            </div>

            {runCancel.canceled && !mutation.isPending && (
              <output className="block text-sm text-muted-foreground">
                {id
                  ? "Pemrosesan dibatalkan. Gambar tetap dipilih."
                  : "Processing canceled. Your images are still selected."}
              </output>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
