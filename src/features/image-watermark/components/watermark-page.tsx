import { useForm, useStore } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { DownloadIcon, FileImageIcon, ImageIcon, Loader2Icon, XIcon } from "lucide-react"
import { useState } from "react"

import { Dropzone } from "@/components/dropzone"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Slider } from "@/components/ui/slider"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { InlineError } from "@/features/tools/components/inline-error"
import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_WATERMARK_BYTES,
  MAX_WATERMARK_LOGO_BYTES,
  MAX_WATERMARK_TEXT_CHARS,
  WATERMARK_FORMAT_EXTENSION,
  WATERMARK_POSITION_LABEL,
  WatermarkFormSchema,
  type WatermarkColor,
  type WatermarkFormat,
  type WatermarkFormValues,
  type WatermarkPosition,
} from "@/libs/schemas/watermark"
import { useLocale } from "@/libs/stores/locale"
import { cn } from "@/libs/utils/cn"
import { formatBytes } from "@/libs/utils/format"
import { watermarkImage, watermarkImageBatch } from "../process"
import { useWatermarkStore } from "../store"

const POSITIONS: ReadonlyArray<WatermarkPosition> = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
]

const FORMAT_LABEL: Record<WatermarkFormat, string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
}

const POSITION_ID: Record<WatermarkPosition, string> = {
  "top-left": "Kiri atas",
  top: "Atas",
  "top-right": "Kanan atas",
  left: "Kiri",
  center: "Tengah",
  right: "Kanan",
  "bottom-left": "Kiri bawah",
  bottom: "Bawah",
  "bottom-right": "Kanan bawah",
  tiled: "Satu gambar penuh",
}

const positionAlignment = (position: WatermarkPosition) => {
  const vertical = position.includes("top")
    ? "items-start"
    : position.includes("bottom")
      ? "items-end"
      : "items-center"
  const horizontal = position.includes("left")
    ? "justify-start"
    : position.includes("right")
      ? "justify-end"
      : "justify-center"

  return cn("flex size-full p-1.5", vertical, horizontal)
}

export function WatermarkPage() {
  const id = useLocale((state) => state.locale === "id")
  const t = (en: string, indonesia: string) => (id ? indonesia : en)
  const positionLabel = id ? POSITION_ID : WATERMARK_POSITION_LABEL
  const {
    file,
    previewUrl,
    logo,
    logoPreviewUrl,
    result,
    setFile,
    setLogo,
    setResult,
    clearResult,
    reset,
  } = useWatermarkStore()
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: watermarkImage,
    onSuccess: (output, input) => {
      if (useWatermarkStore.getState().file === input.file) setResult(output)
    },
  })
  const form = useForm({
    defaultValues: {
      type: "text",
      text: "Yohaku",
      position: "bottom-right",
      opacity: 55,
      rotation: 0,
      size: 18,
      color: "white",
      format: "png",
      quality: 90,
    } as WatermarkFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(WatermarkFormSchema) },
    listeners: {
      onChange: () => {
        clearResult()
        mutation.reset()
        setError(null)
      },
    },
    onSubmit: ({ value }) => {
      if (!file) return

      if (value.type === "text" && !value.text.trim()) {
        setError("Enter watermark text.")

        return
      }

      if (value.type === "logo" && !logo) {
        setError("Choose a logo image.")

        return
      }

      setError(null)
      mutation.mutate({ file, logo, options: value })
    },
  })
  const values = useStore(form.store, (state) => state.values)
  const errorMessage = error ?? mutation.error?.message ?? null

  const handleSelect = (next: File | undefined) => {
    if (!next) return

    mutation.reset()
    setError(null)
    setFile(next)
  }

  const handleRemove = () => {
    mutation.reset()
    setError(null)
    reset()
  }

  const handleLogo = (files: ReadonlyArray<File>) => {
    const next = files[0]

    if (!next) return

    mutation.reset()
    setError(null)
    setLogo(next)
  }

  const options = (
    <div className="flex flex-col gap-5">
      <form.Field name="type">
        {(field) => (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("Watermark", "Tanda air")}</span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={field.state.value === "text" ? "default" : "outline"}
                aria-pressed={field.state.value === "text"}
                onClick={() => field.handleChange("text")}
              >
                {t("Text", "Teks")}
              </Button>
              <Button
                type="button"
                variant={field.state.value === "logo" ? "default" : "outline"}
                aria-pressed={field.state.value === "logo"}
                onClick={() => field.handleChange("logo")}
              >
                Logo
              </Button>
            </div>
          </div>
        )}
      </form.Field>

      {values.type === "text" ? (
        <form.Field name="text">
          {(field) => (
            <div className="flex flex-col gap-2">
              <label htmlFor="watermark-text" className="text-sm font-medium">
                {t("Text", "Teks")}
              </label>
              <input
                id="watermark-text"
                value={field.state.value}
                maxLength={MAX_WATERMARK_TEXT_CHARS}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Yohaku"
                className="h-11 w-full rounded-xl border border-outline-variant bg-surface px-4 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          )}
        </form.Field>
      ) : logo && logoPreviewUrl ? (
        <div className="flex items-center gap-3 rounded-lg bg-surface-container-low p-3">
          <img
            src={logoPreviewUrl}
            alt=""
            className="size-12 rounded-md bg-white object-contain ring-1 ring-outline-variant"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{logo.name}</p>
            <p className="text-xs text-muted-foreground">
              {formatBytes(logo.size)} · {t("up to", "maks.")}{" "}
              {MAX_WATERMARK_LOGO_BYTES / 1024 / 1024} MB
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setLogo(null)}
            aria-label={t("Remove logo", "Hapus logo")}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <Dropzone
          icon={ImageIcon}
          accept="image/png,image/jpeg,image/webp"
          compact
          label={t("Choose a logo", "Pilih logo")}
          hint={t(
            "PNG, JPEG or WebP · transparent PNG works best",
            "PNG, JPEG, atau WebP · gunakan PNG transparan jika ada",
          )}
          onFiles={handleLogo}
        />
      )}

      <form.Field name="position">
        {(field) => (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("Position", "Posisi")}</span>
            <div className="grid w-36 grid-cols-3 gap-1.5">
              {POSITIONS.map((position) => {
                const active = field.state.value === position

                return (
                  <button
                    key={position}
                    type="button"
                    aria-label={positionLabel[position]}
                    aria-pressed={active}
                    onClick={() => field.handleChange(position)}
                    className={cn(
                      "flex size-11 items-center justify-center rounded-md border transition-colors",
                      active
                        ? "border-primary bg-primary-container text-on-primary-container"
                        : "border-outline-variant text-muted-foreground hover:bg-surface-container",
                    )}
                  >
                    <span className={positionAlignment(position)}>
                      <span className="size-2 rounded-full bg-current" />
                    </span>
                  </button>
                )
              })}
            </div>
            <Button
              type="button"
              variant={field.state.value === "tiled" ? "default" : "outline"}
              aria-pressed={field.state.value === "tiled"}
              className="w-36"
              onClick={() => field.handleChange("tiled")}
            >
              {positionLabel.tiled}
            </Button>
          </div>
        )}
      </form.Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <form.Field name="opacity">
          {(field) => (
            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>
                {t("Opacity", "Opasitas")} · {field.state.value}%
              </span>
              <Slider
                aria-label={t("Watermark opacity", "Opasitas tanda air")}
                min={5}
                max={100}
                step={1}
                value={[field.state.value]}
                onValueChange={(value) =>
                  field.handleChange(Array.isArray(value) ? (value[0] ?? field.state.value) : value)
                }
              />
            </label>
          )}
        </form.Field>
        <form.Field name="rotation">
          {(field) => (
            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>
                {t("Rotation", "Rotasi")} · {field.state.value}°
              </span>
              <Slider
                aria-label={t("Watermark rotation", "Rotasi tanda air")}
                min={-90}
                max={90}
                step={1}
                value={[field.state.value]}
                onValueChange={(value) =>
                  field.handleChange(Array.isArray(value) ? (value[0] ?? field.state.value) : value)
                }
              />
            </label>
          )}
        </form.Field>
        <form.Field name="size">
          {(field) => (
            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>
                {t("Size", "Ukuran")} · {field.state.value}% {t("of width", "dari lebar gambar")}
              </span>
              <Slider
                aria-label={t("Watermark size", "Ukuran tanda air")}
                min={5}
                max={60}
                step={1}
                value={[field.state.value]}
                onValueChange={(value) =>
                  field.handleChange(Array.isArray(value) ? (value[0] ?? field.state.value) : value)
                }
              />
            </label>
          )}
        </form.Field>
        <form.Field name="format">
          {(field) => (
            <label className="flex flex-col gap-2 text-sm font-medium">
              <span>{t("Output format", "Format hasil")}</span>
              <select
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value as WatermarkFormat)}
                className="h-11 rounded-xl border border-outline-variant bg-surface px-4 text-sm"
              >
                {(["png", "jpeg", "webp"] as const).map((format) => (
                  <option key={format} value={format}>
                    {FORMAT_LABEL[format]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </form.Field>
        {values.type === "text" && (
          <form.Field name="color">
            {(field) => (
              <label className="flex flex-col gap-2 text-sm font-medium">
                <span>{t("Text color", "Warna teks")}</span>
                <select
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value as WatermarkColor)}
                  className="h-11 rounded-xl border border-outline-variant bg-surface px-4 text-sm"
                >
                  <option value="white">{t("White", "Putih")}</option>
                  <option value="black">{t("Black", "Hitam")}</option>
                </select>
              </label>
            )}
          </form.Field>
        )}
        {values.format !== "png" && (
          <form.Field name="quality">
            {(field) => (
              <label className="flex flex-col gap-2 text-sm font-medium">
                <span>
                  {t("Quality", "Kualitas")} · {field.state.value}
                </span>
                <Slider
                  aria-label={t("Output quality", "Kualitas hasil")}
                  min={1}
                  max={100}
                  step={1}
                  value={[field.state.value]}
                  onValueChange={(value) =>
                    field.handleChange(
                      Array.isArray(value) ? (value[0] ?? field.state.value) : value,
                    )
                  }
                />
              </label>
            )}
          </form.Field>
        )}
      </div>
    </div>
  )

  return (
    <div lang={id ? "id" : "en"} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="image-watermark" japanese="画像の透かし">
        <h1 className="text-3xl font-normal tracking-tight">
          {t("Add a watermark to images", "Tambahkan tanda air pada gambar")}
        </h1>
        <p className="text-muted-foreground">
          {t(
            "Apply the same text or logo to one or more PNG, JPEG, or WebP images. Files stay in your browser.",
            "Tambahkan teks atau logo yang sama pada satu atau beberapa gambar PNG, JPEG, atau WebP. File tetap di browser.",
          )}
        </p>
      </ToolPageHeader>

      <FileDropzone
        accept="image/png,image/jpeg,image/webp"
        file={file}
        icon={FileImageIcon}
        helperText={`PNG, JPEG, WebP · ${MAX_WATERMARK_BYTES / 1024 / 1024} MB per file`}
        disabled={mutation.isPending}
        onSelect={handleSelect}
        onRemove={handleRemove}
        convertBatch={(files, run) => watermarkImageBatch(files, { logo, options: values }, run)}
        batchOptions={
          <Card>
            <CardContent>{options}</CardContent>
          </Card>
        }
      />

      {file && (
        <Card>
          <CardContent className="flex flex-col gap-5">
            <div className="checkerboard flex max-h-72 min-h-40 items-center justify-center overflow-hidden rounded-md">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={t("Preview of the selected file", "Pratinjau gambar yang dipilih")}
                  className="max-h-72 w-full object-contain"
                />
              )}
            </div>

            <form
              className="flex flex-col gap-5"
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <fieldset disabled={mutation.isPending}>{options}</fieldset>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={mutation.isPending} aria-busy={mutation.isPending}>
                  {mutation.isPending ? <Loader2Icon className="animate-spin" /> : null}
                  {mutation.isPending
                    ? t("Adding watermark…", "Menambahkan tanda air…")
                    : t("Add watermark", "Tambahkan tanda air")}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {WATERMARK_FORMAT_EXTENSION[values.format].toUpperCase()} ·{" "}
                  {positionLabel[values.position]}
                </span>
              </div>
              {errorMessage && (
                <InlineError>
                  <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
                </InlineError>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card size="sm" className="bg-tertiary-container text-on-tertiary-container">
          <CardHeader>
            <CardTitle className="text-base">
              {t("Watermarked image", "Gambar dengan tanda air")}
            </CardTitle>
            <CardDescription className="text-on-tertiary-container/80">
              {result.width} × {result.height} · {formatBytes(result.inputBytes)} →{" "}
              {formatBytes(result.bytes)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="checkerboard flex max-h-96 min-h-40 items-center justify-center overflow-hidden rounded-md">
              <img
                src={result.url}
                alt={t("Watermarked result preview", "Pratinjau gambar dengan tanda air")}
                className="max-h-96 w-full object-contain"
              />
            </div>
            <Button
              render={
                <a
                  href={result.url}
                  download={result.fileName}
                  aria-label={`${t("Download", "Unduh")} ${result.fileName}`}
                />
              }
              nativeButton={false}
              className="self-start"
            >
              <DownloadIcon /> {t("Download", "Unduh")} {result.fileName}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
