import { useForm, useStore as useFormStore } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { ArrowRightIcon, DownloadIcon, Loader2Icon, XIcon } from "lucide-react"
import { useState } from "react"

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
import {
  IMAGE_FORMATS,
  ImageToolFormSchema,
  MAX_IMAGE_FILES,
  MAX_IMAGE_TOTAL_BYTES,
  type BatchConvertInput,
  type ImageToolFormValues,
} from "@/libs/schemas/image"
import { formatBytes } from "@/libs/utils/format"
import { isPreviewableImageMime } from "@/libs/utils/image-preview"
import { processImageSelection } from "../batch-process"
import type { ImageToolStore } from "../batch-store"
import { prepareImageFiles, preloadImageToolFormat, type ImageToolMode } from "../process"
import { useImagePreview } from "../use-image-preview"
import { Dropzone } from "@/components/dropzone"
import { BatchImageGrid } from "./batch-image-grid"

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

const formatLabel = (format: ImageToolFormValues["format"]) =>
  format === "original" ? "Keep original" : format === "svg" ? "SVG" : format.toUpperCase()

const toChoice = (value: string | null): ImageToolFormValues["format"] | null => {
  if (value === "original" || value === "svg") {
    return value
  }

  return value !== null && isImageFormat(value) ? value : null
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
  const [failed, setFailed] = useState(false)

  if (!isPreviewableImageMime(mimeType) || failed) {
    return (
      <p className="text-sm">
        {failed
          ? "This result could not be previewed in your browser. Download it to view the file."
          : "This format has no browser preview. Download the file to view it."}
      </p>
    )
  }

  return (
    <img
      src={url}
      alt={`Result preview of ${fileName}`}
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
  const { files, result, addFiles, removeFile, reset, setResult, clearResult } = useStore()
  const single = files.length === 1 ? files[0] : undefined
  const batchResult = result && "zipBytes" in result ? result : null
  const imageResult = result && "mimeType" in result ? result : null
  const preview = useImagePreview(single?.file ?? null, single?.previewUrl ?? null)
  const prepare = useMutation({ mutationFn: prepareImageFiles })
  const mutation = useMutation({
    mutationFn: (input: BatchConvertInput) => processImageSelection(mode, input),
    onSuccess: (output, input) => {
      if (useStore.getState().files === input.files) {
        setResult(output)
      }
    },
  })
  const form = useForm({
    defaultValues: {
      format: allowOriginalFormat ? "original" : "webp",
      quality: 80,
    } as ImageToolFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(ImageToolFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        mutation.reset()
      },
    },
    onSubmit: ({ value }) => {
      if (files.length === 0) {
        return
      }

      clearResult()
      mutation.mutate({ files, ...value })
    },
  })
  const format = useFormStore(form.store, (state) => state.values.format)
  const busy = prepare.isPending || mutation.isPending
  const bulk = mode === "convert"
  const batchHint = `PNG, JPEG, WebP, AVIF, HEIC, GIF or TIFF · up to ${MAX_IMAGE_FILES} images · ${MAX_IMAGE_TOTAL_BYTES / 1024 / 1024} MB total`
  const handleFiles = (incoming: ReadonlyArray<File>) => {
    mutation.reset()
    preloadImageToolFormat(format)

    if (!bulk) {
      addFiles(incoming)

      return
    }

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

  const saved = imageResult
    ? Math.round((1 - imageResult.resultBytes / imageResult.originalBytes) * 100)
    : 0
  const sizeLabel =
    imageResult?.mimeType === "image/svg+xml"
      ? "SVG"
      : saved > 0
        ? `${saved}% smaller`
        : saved === 0
          ? mode === "compress"
            ? "Already optimized"
            : "Same size"
          : `${-saved}% larger`
  const error = mutation.error?.message ?? prepare.error?.message ?? prepare.data?.errors[0]
  const handleReset = () => {
    mutation.reset()
    prepare.reset()
    reset()
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader
        id={mode === "convert" ? "image-convert" : "image-compress"}
        japanese={mode === "convert" ? "画像変換" : "画像圧縮"}
      >
        <h1 className="text-3xl font-normal tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </ToolPageHeader>

      {(bulk || files.length === 0) && (
        <Dropzone
          multiple={bulk}
          compact={files.length > 0}
          disabled={busy}
          onFiles={handleFiles}
          {...(prepare.isPending
            ? { label: "Reading images…" }
            : files.length > 0
              ? { label: "Add more images" }
              : {})}
          {...(bulk ? { hint: batchHint } : {})}
        />
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          {error}
        </p>
      )}

      {files.length > 1 && (
        <BatchImageGrid
          files={files}
          result={batchResult}
          mode="convert"
          disabled={busy}
          onRemove={(id) => {
            mutation.reset()
            prepare.reset()
            removeFile(id)
          }}
        />
      )}

      {files.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="truncate text-base">
              {single?.name ?? `${files.length} images`}
            </CardTitle>
            <CardDescription>
              {single
                ? formatBytes(single.size)
                : "One output format for all images. Download results as a ZIP."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {preview.url ? (
              <img
                src={preview.url}
                alt="Selected file preview"
                className="max-h-72 w-full rounded-md bg-surface-container object-contain"
              />
            ) : preview.isPending ? (
              <p className="text-sm text-muted-foreground">Preparing HEIC preview…</p>
            ) : preview.error ? (
              <p className="text-sm text-muted-foreground">
                Preview unavailable; conversion still works.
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
                    <span className="text-sm font-medium">Output format</span>
                    <Select
                      value={field.state.value}
                      disabled={busy}
                      onValueChange={(value) => {
                        const choice = toChoice(value) ?? "webp"

                        field.handleChange(choice)
                        preloadImageToolFormat(choice)
                      }}
                    >
                      <SelectTrigger className="w-full" aria-label="Image format">
                        <SelectValue>{formatLabel(field.state.value)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {allowOriginalFormat && (
                          <SelectItem value="original">Keep original</SelectItem>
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
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Tracing</span>
                  <p className="text-xs text-muted-foreground">
                    High-detail trace at up to 1024 px.
                  </p>
                </div>
              ) : (
                <form.Field name="quality">
                  {(field) => (
                    <div className="flex flex-col gap-4">
                      <span className="flex justify-between text-sm font-medium">
                        Quality{" "}
                        <span className="text-muted-foreground tabular-nums">
                          {field.state.value}
                        </span>
                      </span>
                      <Slider
                        min={1}
                        max={100}
                        value={[field.state.value]}
                        disabled={busy}
                        aria-label="Quality"
                        onValueChange={(value) =>
                          field.handleChange(
                            Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                          )
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        PNG and TIFF are lossless. Quality sets JPEG, WebP and AVIF strength and the
                        GIF palette. Animated GIFs and WebPs keep their frames when the output is
                        GIF or WebP.
                      </p>
                      {field.state.meta.errors.length > 0 && (
                        <p role="alert" className="text-sm text-error">
                          Quality must be a whole number from 1 to 100.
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
                    <span className="text-sm font-medium">Result preview</span>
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
                    <p className="text-sm font-medium">
                      ZIP ready · {batchResult.items.length} converted ·{" "}
                      {formatBytes(batchResult.zipBytes)}
                    </p>
                    {batchResult.failures.length > 0 && (
                      <ul className="flex flex-col gap-1 text-sm" aria-label="Skipped images">
                        {batchResult.failures.map(({ id, name, message }) => (
                          <li key={id}>
                            {name}: {message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                <Button
                  render={
                    <a
                      href={result.url}
                      download={result.fileName}
                      aria-label={`Download ${result.fileName}`}
                    />
                  }
                  nativeButton={false}
                  className="max-w-full self-start whitespace-normal break-all"
                >
                  <DownloadIcon /> {batchResult ? "Download ZIP" : `Download ${result.fileName}`}
                </Button>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={handleReset} disabled={busy}>
                <XIcon /> {single ? "Remove" : "Clear"}
              </Button>
              <Button type="submit" form="image-tool-form" disabled={busy}>
                {mutation.isPending && <Loader2Icon className="animate-spin" />}
                {mutation.isPending
                  ? "Working…"
                  : single
                    ? actionLabel
                    : `${actionLabel} ${files.length} images`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
