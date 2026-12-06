import { useForm } from "@tanstack/react-form"
import { FileCheck2Icon, FileTextIcon, Loader2Icon, XIcon } from "lucide-react"
import { Schema } from "effect"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Dropzone } from "@/components/dropzone"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_PDF_BYTES, PdfFormValuesSchema, type PdfFormField } from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { createPdfFormDefaults, mapFormValuesToPdfFields } from "../form-values"
import { usePdfFormFill } from "../use-pdf-form-fill"

function FillableFields({
  fileId,
  file,
  fields,
  unsupportedFields,
  model,
}: {
  readonly fileId: string
  readonly file: File
  readonly fields: ReadonlyArray<PdfFormField>
  readonly unsupportedFields: number
  readonly model: ReturnType<typeof usePdfFormFill>
}) {
  const id = useLocale((state) => state.locale) === "id"
  const defaults = createPdfFormDefaults(fields)
  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: Schema.toStandardSchemaV1(PdfFormValuesSchema) },
    listeners: { onChange: model.clearResult },
    onSubmit: ({ value }) => {
      model.fill.mutate({
        source: file,
        values: mapFormValuesToPdfFields(fields, value),
        id: fileId,
      })
    },
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{id ? "Isi formulir" : "Fill the form"}</CardTitle>
        <CardDescription>
          {id
            ? `${fields.length} kolom didukung. PDF tetap di perangkat ini.`
            : `${fields.length} supported ${fields.length === 1 ? "field" : "fields"}. Your PDF stays on this device.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {unsupportedFields > 0 && (
          <p className="mb-5 rounded-lg bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
            {id
              ? `${unsupportedFields} kolom lainnya tidak dapat diedit. Kolom teks, kotak centang, tombol radio, dan daftar pilihan tunggal didukung.`
              : `${unsupportedFields} other ${unsupportedFields === 1 ? "field is" : "fields are"} not editable here. Text fields, checkboxes, radio groups, and single-choice lists are supported.`}
          </p>
        )}
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          {fields.map((description, index) => (
            <form.Field key={description.name} name={`field-${index}`}>
              {(field) => {
                const label = `${description.label}${description.required ? " *" : ""}`

                if (description.kind === "checkbox") {
                  return (
                    <label className="flex items-center gap-3 text-sm font-medium">
                      <input
                        className="size-4 accent-primary"
                        type="checkbox"
                        name={field.name}
                        checked={field.state.value === "true"}
                        disabled={description.readOnly}
                        required={description.required}
                        aria-label={label}
                        onChange={(event) => field.handleChange(String(event.target.checked))}
                      />
                      {label}
                    </label>
                  )
                }

                if (description.kind === "radio") {
                  return (
                    <fieldset className="flex flex-col gap-2">
                      <legend className="text-sm font-medium">{label}</legend>
                      <RadioGroup
                        name={field.name}
                        value={field.state.value}
                        disabled={description.readOnly}
                        required={description.required}
                        onValueChange={field.handleChange}
                      >
                        {description.options.map((option, index) => (
                          <label
                            key={`${option}-${index}`}
                            className="flex items-center gap-3 text-sm"
                          >
                            <RadioGroupItem value={option} />
                            {option}
                          </label>
                        ))}
                      </RadioGroup>
                    </fieldset>
                  )
                }

                if (description.kind === "select") {
                  const selectedIndex = description.options.indexOf(field.state.value)

                  return (
                    <div className="flex flex-col gap-2">
                      <span id={`pdf-form-field-${index}`} className="text-sm font-medium">
                        {label}
                      </span>
                      <Select
                        value={selectedIndex < 0 ? null : String(selectedIndex)}
                        disabled={description.readOnly}
                        required={description.required}
                        onValueChange={(value) => {
                          const option = description.options[Number(value)]

                          if (option !== undefined) field.handleChange(option)
                        }}
                      >
                        <SelectTrigger
                          className="w-full"
                          aria-labelledby={`pdf-form-field-${index}`}
                        >
                          <SelectValue placeholder={id ? "Pilih opsi" : "Choose an option"}>
                            {selectedIndex < 0
                              ? id
                                ? "Pilih opsi"
                                : "Choose an option"
                              : field.state.value}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {description.options.map((option, index) => (
                            <SelectItem key={`${option}-${index}`} value={String(index)}>
                              {option}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )
                }

                if (description.kind !== "text") return null

                return (
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    {label}
                    {description.multiline ? (
                      <textarea
                        className="min-h-28 rounded-xl border border-outline-variant bg-surface px-4 py-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        name={field.name}
                        value={field.state.value}
                        maxLength={description.maxLength}
                        required={description.required}
                        readOnly={description.readOnly}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    ) : (
                      <input
                        className="h-12 rounded-xl border border-outline-variant bg-surface px-4 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                        name={field.name}
                        value={field.state.value}
                        maxLength={description.maxLength}
                        required={description.required}
                        readOnly={description.readOnly}
                        onChange={(event) => field.handleChange(event.target.value)}
                      />
                    )}
                    {description.maxLength !== undefined && (
                      <span className="text-right text-xs text-muted-foreground">
                        {field.state.value.length}/{description.maxLength}
                      </span>
                    )}
                  </label>
                )
              }}
            </form.Field>
          ))}
          <Button type="submit" disabled={model.fill.isPending} aria-busy={model.fill.isPending}>
            {model.fill.isPending ? <Loader2Icon className="animate-spin" /> : <FileCheck2Icon />}
            {model.fill.isPending
              ? id
                ? "Mengisi PDF…"
                : "Filling PDF…"
              : id
                ? "Isi dan unduh PDF"
                : "Fill and download PDF"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export function PdfFormFillPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfFormFill()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-form-fill" japanese="PDFフォームに入力">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Isi formulir PDF" : "Fill PDF forms"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Isi kolom teks, kotak centang, tombol radio, dan daftar pilihan pada PDF. Dokumen diproses di browser Anda."
            : "Fill interactive PDF text fields, checkboxes, radio buttons, and dropdowns. Your document is processed in your browser."}
        </p>
      </ToolPageHeader>

      {!model.file ? (
        <Dropzone
          accept="application/pdf,.pdf"
          icon={FileTextIcon}
          hint={`${id ? "PDF · maks." : "PDF · up to"} ${MAX_PDF_BYTES / 1024 / 1024} MB`}
          label={
            id
              ? "Seret PDF dengan formulir ke sini atau klik untuk memilih"
              : "Drop a fillable PDF here, or click to browse"
          }
          onFiles={(files) => model.selectFile(files[0])}
        />
      ) : (
        <Card size="sm">
          <CardContent className="flex items-center gap-3 p-3">
            <FileTextIcon className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{model.file.name}</p>
              <p className="text-sm text-muted-foreground">
                {formatBytes(model.file.size)}
                {model.inspection.data
                  ? ` · ${model.inspection.data.pageCount} ${id ? "halaman" : "pages"}`
                  : ""}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={id ? "Hapus PDF" : "Remove PDF"}
              onClick={model.removeFile}
            >
              <XIcon />
            </Button>
          </CardContent>
        </Card>
      )}

      {model.error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{model.error}</ProcessingErrorMessage>
        </p>
      )}

      {model.inspection.isFetching && (
        <Card>
          <CardContent className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            {id ? "Mencari kolom formulir…" : "Finding fillable fields…"}
          </CardContent>
        </Card>
      )}

      {model.file && model.inspection.data && (
        <FillableFields
          key={model.file.id}
          fileId={model.file.id}
          file={model.file.file}
          fields={model.inspection.data.fields}
          unsupportedFields={model.inspection.data.unsupportedFields}
          model={model}
        />
      )}

      {model.fill.error && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{model.fill.error.message}</ProcessingErrorMessage>
        </p>
      )}

      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail={id ? "Kolom formulir tetap bisa diedit" : "The filled form remains editable"}
        />
      )}

      <p className="text-xs text-muted-foreground">
        {id
          ? "Mendukung AcroForm standar, bukan hasil pindai atau XFA. Perubahan menulis ulang PDF dan bisa membatalkan tanda tangan digital. Teks di luar encoding font standar PDF mungkin tidak didukung."
          : "Supports standard PDF AcroForms, not scanned forms or XFA. Editing rewrites the PDF and may invalidate existing digital signatures. Text outside the standard PDF font encoding may not be supported."}
      </p>
    </div>
  )
}
