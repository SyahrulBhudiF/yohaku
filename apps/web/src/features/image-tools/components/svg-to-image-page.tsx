import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { FileImageIcon, Loader2Icon, ShapesIcon, XIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Slider } from "@/components/ui/slider"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import {
  Checkerboard,
  ImageFileCard,
  ImageResultCard,
} from "@/features/image-tools/components/image-result-parts"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { useIncomingFiles } from "@/features/tools/use-file-routing"
import {
  MAX_SVG_BYTES,
  MAX_SVG_PIXELS,
  MAX_SVG_SIDE,
  SvgToImageFormSchema,
  type SvgOutputFormat,
  type SvgToImageFormValues,
} from "@/libs/schemas/svg-to-image"
import { useLocale } from "@/libs/stores/locale"
import { convertSvgToImageBatch } from "../svg-to-image-process"
import { useSvgToImage } from "../use-svg-to-image"

const formatLabel = (format: SvgOutputFormat) => (format === "png" ? "PNG" : "WebP")

export function SvgToImagePage() {
  const model = useSvgToImage()
  const incoming = useIncomingFiles("/image/svg-to-image")
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const form = useForm({
    defaultValues: { format: "png", width: 1024, quality: 90 } as SvgToImageFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(SvgToImageFormSchema) },
    listeners: {
      onChange: () => {
        model.clearResult()
        model.convert.reset()
      },
    },
    onSubmit: ({ value }) => {
      if (!model.file) return

      model.convert.mutate({ file: model.file, ...value })
    },
  })
  const error = model.selectionError ?? model.convert.error?.message ?? null
  const pending = model.convert.isPending

  const options = (
    <div className="grid gap-6 sm:grid-cols-2">
      <form.Field name="format">
        {(field) => (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Format</span>
            <Select
              value={field.state.value}
              onValueChange={(value) => field.handleChange(value as SvgOutputFormat)}
            >
              <SelectTrigger className="w-full" aria-label={id ? "Format hasil" : "Output format"}>
                <SelectValue>{formatLabel(field.state.value)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="png">PNG</SelectItem>
                <SelectItem value="webp">WebP</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </form.Field>

      <form.Field name="width">
        {(field) => (
          <div className="flex flex-col gap-2">
            <label htmlFor="svg-width" className="text-sm font-medium">
              {id ? "Lebar (px)" : "Width (px)"}
            </label>
            <Input
              id="svg-width"
              type="number"
              min={16}
              max={MAX_SVG_SIDE}
              aria-invalid={field.state.meta.errors.length > 0}
              aria-describedby={field.state.meta.errors.length > 0 ? "svg-width-error" : undefined}
              value={field.state.value}
              onChange={(event) => field.handleChange(Number(event.target.value))}
            />
            {field.state.meta.errors.length > 0 && (
              <p id="svg-width-error" role="alert" className="text-sm text-error">
                {id
                  ? `Lebar harus antara 16 dan ${MAX_SVG_SIDE} px.`
                  : `Width must be between 16 and ${MAX_SVG_SIDE} px.`}
              </p>
            )}
          </div>
        )}
      </form.Field>

      <form.Subscribe selector={(state) => state.values.format}>
        {(format) =>
          format === "webp" && (
            <form.Field name="quality">
              {(field) => (
                <div className="flex flex-col gap-4 sm:col-span-2">
                  <span className="flex justify-between text-sm font-medium">
                    {id ? "Kualitas" : "Quality"}{" "}
                    <span className="text-muted-foreground tabular-nums">{field.state.value}</span>
                  </span>
                  <Slider
                    min={1}
                    max={100}
                    value={[field.state.value]}
                    aria-label={id ? "Kualitas" : "Quality"}
                    onValueChange={(value) =>
                      field.handleChange(
                        Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                      )
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    {id
                      ? "PNG mempertahankan transparansi tanpa mengurangi kualitas. WebP juga mendukung transparansi dan mengikuti setelan kualitas."
                      : "PNG keeps transparency and is lossless. WebP uses the quality setting and supports transparency too."}
                  </p>
                </div>
              )}
            </form.Field>
          )
        }
      </form.Subscribe>

      <p className="text-sm text-muted-foreground sm:col-span-2">
        {id
          ? `Tinggi mengikuti rasio SVG. Ukuran dibatasi hingga ${MAX_SVG_SIDE} px per sisi dan ${MAX_SVG_PIXELS / 1_000_000} megapiksel.`
          : `The height follows the SVG's aspect ratio. Large SVGs are capped at ${MAX_SVG_SIDE} px per side and ${MAX_SVG_PIXELS / 1_000_000} megapixels.`}
      </p>
    </div>
  )

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="svg-to-image" japanese="SVGから画像へ">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "SVG ke PNG / WebP" : "SVG to PNG / WebP"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ubah satu atau beberapa SVG ke PNG atau WebP dengan lebar yang sama. File tidak diunggah."
            : "Convert SVG files to PNG or WebP at a shared width. Nothing is uploaded."}
        </p>
      </ToolPageHeader>

      {model.file === null || incoming ? (
        <FileDropzone
          routing={{ path: "/image/svg-to-image" }}
          icon={ShapesIcon}
          file={null}
          helperText={
            id
              ? `SVG hingga ${MAX_SVG_BYTES / 1024 / 1024} MB · Foto terdeteksi otomatis`
              : `SVG up to ${MAX_SVG_BYTES / 1024 / 1024} MB · Photos detected automatically`
          }
          onSelect={model.selectFile}
          onRemove={model.clear}
          convertBatch={(files, run) => convertSvgToImageBatch(files, form.state.values, run)}
          batchOptions={options}
        />
      ) : (
        <>
          <ImageFileCard
            file={model.file}
            previewUrl={model.previewUrl}
            disabled={pending}
            onRemove={model.clear}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{id ? "Hasil" : "Output"}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                id="svg-to-image-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void form.handleSubmit()
                }}
              >
                {options}
              </form>
            </CardContent>
          </Card>

          {model.result && (
            <ImageResultCard
              result={model.result}
              title={id ? "Gambar siap diunduh" : "Your image is ready"}
              description={`${model.result.width}×${model.result.height} · ${formatLabel(form.state.values.format)}`}
            >
              <Checkerboard className="flex max-h-80 min-h-40 items-center justify-center">
                <img
                  src={model.result.url}
                  alt={id ? "Pratinjau gambar hasil konversi" : "Converted SVG preview"}
                  className="max-h-80 w-full object-contain"
                />
              </Checkerboard>
            </ImageResultCard>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={model.clear} disabled={pending}>
              <XIcon /> {id ? "Hapus" : "Remove"}
            </Button>
            <Button type="submit" form="svg-to-image-form" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : <FileImageIcon />}
              {id
                ? pending
                  ? "Mengonversi…"
                  : "Konversi SVG"
                : pending
                  ? "Converting…"
                  : "Convert SVG"}
            </Button>
          </div>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
        </p>
      )}
    </div>
  )
}
