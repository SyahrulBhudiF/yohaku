import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Schema } from "effect"
import { BarcodeIcon, CheckIcon, CopyIcon, DownloadIcon, ScanLineIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Dropzone } from "@/components/dropzone"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  BARCODE_FORMATS,
  BarcodeFormSchema,
  MAX_BARCODE_IMAGE_BYTES,
  MAX_BARCODE_IMAGE_PIXELS,
  MAX_BARCODE_VALUE_CHARS,
  type BarcodeFormat,
  type BarcodeFormValues,
} from "@/libs/schemas/barcode"
import { useLocale } from "@/libs/stores/locale"
import { useCopyText } from "@/libs/utils/use-copy-text"
import { generateBarcode, scanBarcodeImage } from "../process"

const BARCODE_FORMAT_LABEL: Record<BarcodeFormat, string> = {
  code128: "Code 128",
  ean13: "EAN-13",
  upca: "UPC-A",
}

const BARCODE_FORMAT_HINT: Record<BarcodeFormat, string> = {
  code128: "Printable ASCII text or numbers.",
  ean13: "12 digits; the 13th check digit is added automatically.",
  upca: "11 digits; the 12th check digit is added automatically.",
}

const BARCODE_FORMAT_HINT_ID: Record<BarcodeFormat, string> = {
  code128: "Gunakan angka atau karakter ASCII yang dapat dicetak.",
  ean13: "Masukkan 12 digit. Digit pemeriksa ke-13 ditambahkan otomatis.",
  upca: "Masukkan 11 digit. Digit pemeriksa ke-12 ditambahkan otomatis.",
}

const BARCODE_FORMAT_PLACEHOLDER: Record<BarcodeFormat, string> = {
  code128: "YOHaku-2026",
  ean13: "490123456789",
  upca: "03600029145",
}

export function BarcodePage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const reading = id ? "Membaca gambar…" : "Reading image…"
  const copy = useCopyText()
  const generate = useMutation({ mutationFn: generateBarcode })
  const scan = useMutation({
    mutationFn: scanBarcodeImage,
    onMutate: copy.reset,
  })
  const form = useForm({
    defaultValues: { format: "code128", value: "" } as BarcodeFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(BarcodeFormSchema) },
    listeners: {
      onChange: () => generate.reset(),
    },
    onSubmit: ({ value }) => generate.mutate(value),
  })

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <ToolPageHeader id="barcode" japanese="バーコード作成・読取">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Buat dan baca barcode" : "Barcode generator & reader"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Buat barcode Code 128, EAN-13, atau UPC-A, atau baca barcode dari gambar. Semua data tetap di perangkat Anda."
            : "Create Code 128, EAN-13 or UPC-A barcodes, or read one from an image. Everything stays on your device."}
        </p>
      </ToolPageHeader>

      <div className="grid items-start gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarcodeIcon aria-hidden="true" className="size-5" />
              {id ? "Buat barcode" : "Create a barcode"}
            </CardTitle>
            <CardDescription>
              {id
                ? "Pilih format dan masukkan isi barcode. Unduh hasilnya sebagai PNG atau SVG."
                : "Choose a format and enter the value. Download the result as PNG or SVG."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                void form.handleSubmit()
              }}
            >
              <form.Field name="format">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="barcode-format" className="text-sm font-medium">
                      Format
                    </label>
                    <select
                      id="barcode-format"
                      aria-describedby="barcode-format-hint"
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value as BarcodeFormat)}
                      className="h-12 rounded-xl border border-outline-variant bg-surface px-4 text-sm"
                    >
                      {BARCODE_FORMATS.map((format) => (
                        <option key={format} value={format}>
                          {BARCODE_FORMAT_LABEL[format]}
                        </option>
                      ))}
                    </select>
                    <p id="barcode-format-hint" className="text-xs text-muted-foreground">
                      {(id ? BARCODE_FORMAT_HINT_ID : BARCODE_FORMAT_HINT)[field.state.value]}
                    </p>
                  </div>
                )}
              </form.Field>

              <form.Field name="value">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="barcode-value" className="text-sm font-medium">
                      {id ? "Isi barcode" : "Value"}
                    </label>
                    <input
                      id="barcode-value"
                      name={field.name}
                      type="text"
                      value={field.state.value}
                      maxLength={MAX_BARCODE_VALUE_CHARS}
                      aria-invalid={field.state.meta.errors.length > 0}
                      aria-describedby={
                        field.state.meta.errors.length > 0
                          ? "barcode-format-hint barcode-value-error"
                          : "barcode-format-hint"
                      }
                      className="h-12 w-full rounded-xl border border-outline-variant bg-surface px-4 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      placeholder={BARCODE_FORMAT_PLACEHOLDER[form.state.values.format]}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    <span className="text-right text-xs text-muted-foreground">
                      {field.state.value.length}/{MAX_BARCODE_VALUE_CHARS}{" "}
                      {id ? "karakter" : "characters"}
                    </span>
                    {field.state.meta.errors.length > 0 && (
                      <p id="barcode-value-error" role="alert" className="text-sm text-error">
                        {id
                          ? `Masukkan isi barcode, maksimal ${MAX_BARCODE_VALUE_CHARS} karakter.`
                          : `Enter a value up to ${MAX_BARCODE_VALUE_CHARS} characters.`}
                      </p>
                    )}
                  </div>
                )}
              </form.Field>

              <Button type="submit" disabled={generate.isPending} aria-busy={generate.isPending}>
                <BarcodeIcon />
                {generate.isPending
                  ? id
                    ? "Membuat barcode…"
                    : "Creating…"
                  : id
                    ? "Buat barcode"
                    : "Create barcode"}
              </Button>
              {generate.error && (
                <p
                  role="alert"
                  className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
                >
                  <ProcessingErrorMessage>{generate.error.message}</ProcessingErrorMessage>
                </p>
              )}
            </form>

            {generate.data && (
              <div className="mt-5 flex flex-col gap-4 rounded-xl bg-surface-container-low p-4">
                <div className="rounded-lg bg-white p-3">
                  <img
                    src={generate.data.svgDataUrl}
                    alt={
                      id
                        ? `Barcode ${BARCODE_FORMAT_LABEL[generate.data.format]} untuk ${generate.data.text}`
                        : `${BARCODE_FORMAT_LABEL[generate.data.format]} barcode for ${generate.data.text}`
                    }
                    className="mx-auto max-h-40 w-full object-contain"
                  />
                </div>
                <p className="text-sm break-all">
                  {id ? "Isi barcode:" : "Encoded value:"}{" "}
                  <span className="font-mono text-on-surface">{generate.data.text}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    render={
                      <a
                        href={generate.data.pngDataUrl}
                        download={`${generate.data.fileName}.png`}
                        aria-label={
                          id
                            ? `Unduh PNG ${generate.data.fileName}`
                            : `Download ${generate.data.fileName} PNG`
                        }
                      />
                    }
                    nativeButton={false}
                  >
                    <DownloadIcon />
                    {id ? "Unduh PNG" : "Download PNG"}
                  </Button>
                  <Button
                    variant="secondary"
                    render={
                      <a
                        href={generate.data.svgDataUrl}
                        download={`${generate.data.fileName}.svg`}
                        aria-label={
                          id
                            ? `Unduh SVG ${generate.data.fileName}`
                            : `Download ${generate.data.fileName} SVG`
                        }
                      />
                    }
                    nativeButton={false}
                  >
                    <DownloadIcon />
                    {id ? "Unduh SVG" : "Download SVG"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScanLineIcon aria-hidden="true" className="size-5" />
              {id ? "Baca barcode" : "Read a barcode"}
            </CardTitle>
            <CardDescription>
              {id
                ? "Pilih gambar PNG, JPEG, WebP, AVIF, atau GIF yang memuat barcode Code 128, EAN-13, atau UPC-A yang terlihat jelas."
                : "Select a PNG, JPEG, WebP, AVIF or GIF image with a visible Code 128, EAN-13 or UPC-A barcode."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Dropzone
              accept="image/png,image/jpeg,image/webp,image/avif,image/gif,.png,.jpg,.jpeg,.webp,.avif,.gif"
              disabled={scan.isPending}
              {...(scan.isPending ? { label: reading } : {})}
              hint={
                id
                  ? `PNG, JPEG, WebP, AVIF, atau GIF · maksimal ${MAX_BARCODE_IMAGE_BYTES / 1024 / 1024} MB`
                  : `PNG, JPEG, WebP, AVIF or GIF · up to ${MAX_BARCODE_IMAGE_BYTES / 1024 / 1024} MB`
              }
              onFiles={(files) => {
                const file = files[0]

                if (file) {
                  scan.reset()
                  scan.mutate(file)
                }
              }}
            />
            <p className="text-xs text-muted-foreground">
              {id
                ? `Barcode dibaca langsung di browser. Resolusi gambar maksimal ${MAX_BARCODE_IMAGE_PIXELS / 1_000_000} megapiksel.`
                : `Decoding happens locally in your browser. Images over ${MAX_BARCODE_IMAGE_PIXELS / 1_000_000} megapixels are rejected.`}
            </p>
            {scan.isPending && <output className="text-sm text-muted-foreground">{reading}</output>}
            {scan.error && (
              <p
                role="alert"
                className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
              >
                <ProcessingErrorMessage>{scan.error.message}</ProcessingErrorMessage>
              </p>
            )}
            {scan.data && (
              <div className="flex flex-col gap-3 rounded-xl bg-surface-container-low p-4">
                <p className="text-sm">
                  Format: <span className="font-medium">{scan.data.format}</span>
                </p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 font-mono text-sm">
                  {scan.data.text}
                </pre>
                <Button
                  type="button"
                  variant="secondary"
                  className="self-start"
                  onClick={() => copy.copy(scan.data.text)}
                >
                  {copy.status === "copied" ? <CheckIcon /> : <CopyIcon />}
                  {copy.status === "copied"
                    ? id
                      ? "Tersalin"
                      : "Copied"
                    : id
                      ? "Salin teks barcode"
                      : "Copy decoded text"}
                </Button>
                {copy.status === "failed" && (
                  <p role="alert" className="text-sm text-error">
                    {id
                      ? "Teks tidak bisa disalin otomatis. Pilih dan salin teks barcode di atas."
                      : "Clipboard access failed. Select and copy the decoded text above."}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
