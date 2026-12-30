import { useForm } from "@tanstack/react-form"
import { DownloadIcon, FileLock2Icon, UnlockKeyholeIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { Schema } from "effect"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { PdfDropzone } from "@/features/pdf-tools/components/pdf-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_PDF_BYTES,
  MAX_PDF_PASSWORD_LENGTH,
  MIN_PDF_PASSWORD_LENGTH,
  PdfProtectFormSchema,
  PdfUnlockFormSchema,
} from "@/libs/schemas/pdf"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import { isPdfFile } from "@/features/pdf-tools/validation"
import { usePdfProtect, type PdfProtectionMode } from "../use-pdf-protect"

export function PdfProtectPage() {
  const id = useLocale((state) => state.locale) === "id"
  const model = usePdfProtect()
  const [fileIssue, setFileIssue] = useState<"type" | "empty" | "size" | null>(null)
  const [passwordMismatch, setPasswordMismatch] = useState(false)
  const limit = MAX_PDF_BYTES / 1024 / 1024
  const fileError =
    fileIssue === "type"
      ? id
        ? "Pilih file PDF."
        : "Choose a PDF file."
      : fileIssue === "empty"
        ? id
          ? "File PDF ini kosong."
          : "This PDF is empty."
        : fileIssue === "size"
          ? id
            ? `Ukuran PDF maksimal ${limit} MB.`
            : `PDFs can be at most ${limit} MB.`
          : null
  const protectForm = useForm({
    defaultValues: { password: "", confirmation: "" },
    validators: { onChange: Schema.toStandardSchemaV1(PdfProtectFormSchema) },
    onSubmit: ({ value }) => {
      if (!model.file) return
      setPasswordMismatch(false)

      if (value.password !== value.confirmation) {
        setPasswordMismatch(true)

        return
      }

      model.protect.mutate({ file: model.file, ...value })
    },
  })
  const unlockForm = useForm({
    defaultValues: { password: "" },
    validators: { onChange: Schema.toStandardSchemaV1(PdfUnlockFormSchema) },
    onSubmit: ({ value }) => {
      if (!model.file) return
      setPasswordMismatch(false)
      model.unlock.mutate({ file: model.file, ...value })
    },
  })
  const operationError =
    model.mode === "protect" ? model.protect.error?.message : model.unlock.error?.message

  const selectFile = (incoming: ReadonlyArray<File>) => {
    const file = incoming[0]

    if (!file) return

    model.clear()
    protectForm.reset()
    unlockForm.reset()
    setFileIssue(null)
    setPasswordMismatch(false)

    if (!isPdfFile(file)) {
      setFileIssue("type")

      return
    }

    if (file.size === 0 || file.size > MAX_PDF_BYTES) {
      setFileIssue(file.size === 0 ? "empty" : "size")

      return
    }

    model.setFile(file)
  }

  const selectMode = (mode: PdfProtectionMode) => {
    protectForm.reset()
    unlockForm.reset()
    setPasswordMismatch(false)
    model.selectMode(mode)
  }

  const clear = () => {
    model.clear()
    protectForm.reset()
    unlockForm.reset()
    setFileIssue(null)
    setPasswordMismatch(false)
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="pdf-protect" japanese="PDFの保護・解除">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Lindungi atau buka kunci PDF" : "Protect or unlock PDF"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Tambahkan atau hapus perlindungan kata sandi AES-256 langsung di browser Anda. Kata sandi dan PDF tidak diunggah."
            : "Add or remove AES-256 password protection locally in your browser. Your password and PDF are never uploaded."}
        </p>
      </ToolPageHeader>

      {!model.file ? (
        <PdfDropzone
          onFiles={(files) => selectFile(files)}
          hint={`${id ? "PDF · maks." : "PDF only · up to"} ${limit} MB`}
        />
      ) : (
        <Card size="sm">
          <CardContent className="flex items-center gap-4 p-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
              <FileLock2Icon />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{model.file.name}</span>
              <span className="text-sm text-muted-foreground">{formatBytes(model.file.size)}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={clear}
              aria-label={id ? "Hapus PDF" : "Remove PDF"}
            >
              <XIcon />
            </Button>
          </CardContent>
        </Card>
      )}

      {fileError && !model.file && (
        <p role="alert" className="text-sm text-on-error-container">
          {fileError}
        </p>
      )}

      {model.file && (
        <>
          <fieldset
            className="flex w-fit rounded-full bg-surface-container-low p-1"
            aria-label={id ? "Tindakan untuk PDF" : "PDF action"}
          >
            <Button
              type="button"
              size="sm"
              variant={model.mode === "protect" ? "secondary" : "ghost"}
              aria-pressed={model.mode === "protect"}
              onClick={() => selectMode("protect")}
            >
              <FileLock2Icon />
              {id ? "Lindungi" : "Protect"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={model.mode === "unlock" ? "secondary" : "ghost"}
              aria-pressed={model.mode === "unlock"}
              onClick={() => selectMode("unlock")}
            >
              <UnlockKeyholeIcon />
              {id ? "Buka kunci" : "Unlock"}
            </Button>
          </fieldset>

          {model.mode === "protect" ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                void protectForm.handleSubmit()
              }}
            >
              <div className="flex flex-col gap-2">
                <protectForm.Field name="password">
                  {(field) => (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="pdf-new-password" className="text-sm font-medium">
                        {id ? "Kata sandi baru" : "New password"}
                      </label>
                      <Input
                        id="pdf-new-password"
                        type="password"
                        autoComplete="new-password"
                        maxLength={MAX_PDF_PASSWORD_LENGTH}
                        value={field.state.value}
                        onChange={(event) => {
                          setPasswordMismatch(false)
                          field.handleChange(event.target.value)
                        }}
                        placeholder={id ? "Minimal 8 karakter" : "At least 8 characters"}
                        aria-invalid={field.state.meta.errors.length > 0}
                        aria-describedby={
                          field.state.meta.errors.length > 0 ? "pdf-new-password-error" : undefined
                        }
                      />
                      {field.state.meta.errors.length > 0 && (
                        <p id="pdf-new-password-error" role="alert" className="text-sm text-error">
                          {id
                            ? `Gunakan kata sandi sepanjang ${MIN_PDF_PASSWORD_LENGTH} hingga ${MAX_PDF_PASSWORD_LENGTH} karakter.`
                            : `Use a password between ${MIN_PDF_PASSWORD_LENGTH} and ${MAX_PDF_PASSWORD_LENGTH} characters.`}
                        </p>
                      )}
                    </div>
                  )}
                </protectForm.Field>
                <protectForm.Field name="confirmation">
                  {(field) => (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="pdf-confirm-password" className="text-sm font-medium">
                        {id ? "Ulangi kata sandi" : "Confirm password"}
                      </label>
                      <Input
                        id="pdf-confirm-password"
                        type="password"
                        autoComplete="new-password"
                        maxLength={MAX_PDF_PASSWORD_LENGTH}
                        value={field.state.value}
                        onChange={(event) => {
                          setPasswordMismatch(false)
                          field.handleChange(event.target.value)
                        }}
                        placeholder={
                          id
                            ? "Masukkan kembali kata sandi yang sama"
                            : "Enter the same password again"
                        }
                        aria-invalid={passwordMismatch || field.state.meta.errors.length > 0}
                        aria-describedby={
                          passwordMismatch || field.state.meta.errors.length > 0
                            ? "pdf-confirm-password-error"
                            : undefined
                        }
                      />
                      {(passwordMismatch || field.state.meta.errors.length > 0) && (
                        <p
                          id="pdf-confirm-password-error"
                          role="alert"
                          className="text-sm text-error"
                        >
                          {passwordMismatch
                            ? id
                              ? "Kata sandi tidak cocok."
                              : "The passwords do not match."
                            : id
                              ? "Masukkan kembali kata sandi yang sama."
                              : "Enter the same password again."}
                        </p>
                      )}
                    </div>
                  )}
                </protectForm.Field>
              </div>
              <p className="text-xs text-muted-foreground">
                {id
                  ? "PDF dilindungi dengan AES-256. Gunakan kata sandi yang sama untuk membuka dan mengelola PDF. Simpan di tempat yang aman karena kata sandi tidak bisa dipulihkan."
                  : "Uses AES-256. The same password opens and manages the protected PDF. Save it somewhere safe; it cannot be recovered."}
              </p>
              <Button type="submit" className="self-end" disabled={model.protect.isPending}>
                {model.protect.isPending
                  ? id
                    ? "Melindungi PDF…"
                    : "Protecting PDF…"
                  : id
                    ? "Lindungi PDF"
                    : "Protect PDF"}
              </Button>
            </form>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                void unlockForm.handleSubmit()
              }}
            >
              <unlockForm.Field name="password">
                {(field) => (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="pdf-current-password" className="text-sm font-medium">
                      {id ? "Kata sandi PDF saat ini" : "Current PDF password"}
                    </label>
                    <Input
                      id="pdf-current-password"
                      type="password"
                      autoComplete="current-password"
                      maxLength={MAX_PDF_PASSWORD_LENGTH}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder={
                        id
                          ? "Masukkan kata sandi untuk membuka PDF ini"
                          : "Enter the password used to open this PDF"
                      }
                      aria-invalid={field.state.meta.errors.length > 0}
                      aria-describedby={
                        field.state.meta.errors.length > 0
                          ? "pdf-current-password-error"
                          : undefined
                      }
                    />
                    {field.state.meta.errors.length > 0 && (
                      <p
                        id="pdf-current-password-error"
                        role="alert"
                        className="text-sm text-error"
                      >
                        {id
                          ? `Masukkan kata sandi dengan maksimal ${MAX_PDF_PASSWORD_LENGTH} karakter.`
                          : `Enter a password up to ${MAX_PDF_PASSWORD_LENGTH} characters long.`}
                      </p>
                    )}
                  </div>
                )}
              </unlockForm.Field>
              <Button type="submit" className="self-end" disabled={model.unlock.isPending}>
                {model.unlock.isPending
                  ? id
                    ? "Membuka kunci PDF…"
                    : "Unlocking PDF…"
                  : id
                    ? "Hapus perlindungan kata sandi"
                    : "Remove password protection"}
              </Button>
            </form>
          )}

          {!passwordMismatch && operationError && (
            <p
              role="alert"
              className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
            >
              <ProcessingErrorMessage>{operationError}</ProcessingErrorMessage>
            </p>
          )}

          {model.result && (
            <div className="rounded-xl bg-tertiary-container p-4 text-on-tertiary-container">
              <p className="font-medium">
                {model.result.operation === "protected"
                  ? id
                    ? "PDF dilindungi"
                    : "PDF protected"
                  : id
                    ? "Kunci PDF dibuka"
                    : "PDF unlocked"}
              </p>
              <p className="mt-1 text-sm">
                {formatBytes(model.result.inputBytes)} → {formatBytes(model.result.outputBytes)}
              </p>
              {model.result.operation === "protected" && (
                <p className="mt-1 text-sm">
                  {id
                    ? "Ingat kata sandi Anda. Yohaku tidak menyimpannya."
                    : "Remember your password; it is not stored."}
                </p>
              )}
              <Button
                className="mt-3"
                render={
                  <a
                    href={model.result.url}
                    download={model.result.fileName}
                    aria-label={id ? "Unduh PDF" : "Download PDF"}
                  />
                }
                nativeButton={false}
              >
                <DownloadIcon />
                {id ? "Unduh PDF" : "Download PDF"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
