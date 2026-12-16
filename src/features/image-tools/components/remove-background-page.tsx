import { useMutation } from "@tanstack/react-query"
import { FileImageIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_IMAGE_BYTES } from "@/libs/schemas/image"
import { useLocale } from "@/libs/stores/locale"
import {
  removeImageBackground,
  removeImageBackgroundBatch,
  validateRemoveBackgroundFile,
} from "../remove-background"
import { useRemoveBackgroundStore } from "../store"
import { Dropzone } from "@/components/dropzone"
import { Checkerboard, ImageFileCard, ImageResultCard } from "./image-result-parts"

export function RemoveBackgroundPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const { file, previewUrl, result, setFile, setResult, reset } = useRemoveBackgroundStore()
  const [error, setError] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: (next: File) => removeImageBackground({ file: next }),
    onSuccess: setResult,
  })
  const selectFile = useMutation({ mutationFn: validateRemoveBackgroundFile })
  const errorMessage = error ?? selectFile.error?.message ?? mutation.error?.message ?? null

  const handleFile = (next: File | undefined) => {
    if (!next) {
      return
    }

    mutation.reset()
    setError(null)
    selectFile.mutate(next, {
      onSuccess: (result) => {
        if (result.ok) {
          setFile(result.file)

          return
        }

        setError(result.message)
      },
    })
  }

  const handleRemove = () => {
    mutation.reset()
    selectFile.reset()
    setError(null)
    reset()
  }

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="image-remove-background" japanese="背景除去">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Hapus latar belakang" : "Remove background"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Hapus latar belakang yang seragam dan unduh PNG transparan. Alat ini paling cocok untuk foto studio. Semua diproses di browser Anda."
            : "Remove a uniform background and download a transparent PNG. Best for studio shots; everything runs in your browser."}
        </p>
      </ToolPageHeader>

      {file === null ? (
        <FileDropzone
          accept="image/png,image/jpeg,image/webp"
          icon={FileImageIcon}
          file={null}
          disabled={mutation.isPending || selectFile.isPending}
          onSelect={handleFile}
          onRemove={handleRemove}
          helperText={
            id
              ? `PNG, JPEG, atau WebP · maksimal ${MAX_IMAGE_BYTES / 1024 / 1024} MB`
              : `PNG, JPEG, or WebP · up to ${MAX_IMAGE_BYTES / 1024 / 1024} MB`
          }
          convertBatch={removeImageBackgroundBatch}
        />
      ) : (
        <Dropzone
          accept="image/png,image/jpeg,image/webp"
          compact
          disabled={mutation.isPending || selectFile.isPending}
          onFiles={(files) => handleFile(files[0])}
          label={id ? "Ganti gambar" : "Replace image"}
          hint={id ? "PNG, JPEG, atau WebP" : "PNG, JPEG, or WebP"}
        />
      )}

      {errorMessage && file === null && (
        <p
          role="alert"
          className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
        </p>
      )}

      {file && (
        <ImageFileCard
          file={file}
          previewUrl={previewUrl}
          disabled={mutation.isPending}
          onRemove={handleRemove}
        />
      )}

      {file && (
        <Card>
          <CardContent className="flex flex-col gap-6 pt-6">
            {mutation.isPending && (
              <output className="flex items-center gap-2 text-sm font-medium">
                <Loader2Icon aria-hidden="true" className="size-4 animate-spin" />
                {id ? "Menghapus latar belakang…" : "Removing background…"}
              </output>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="rounded-md bg-error-container px-4 py-3 text-sm text-on-error-container"
              >
                <ProcessingErrorMessage>{errorMessage}</ProcessingErrorMessage>
              </p>
            )}

            {result && (
              <ImageResultCard
                result={result}
                title={id ? "PNG siap diunduh" : "PNG ready"}
                description={`${result.width} × ${result.height}`}
              >
                <Checkerboard className="flex max-h-80 min-h-40 items-center justify-center">
                  <img
                    src={result.url}
                    alt={
                      id ? "Pratinjau gambar tanpa latar belakang" : "Background-removed preview"
                    }
                    className="max-h-80 w-full object-contain"
                  />
                </Checkerboard>
              </ImageResultCard>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="ghost" onClick={handleRemove} disabled={mutation.isPending}>
                <Trash2Icon /> {id ? "Hapus" : "Clear"}
              </Button>
              <Button
                type="button"
                onClick={() => mutation.mutate(file)}
                disabled={mutation.isPending}
              >
                {mutation.isPending && <Loader2Icon className="animate-spin" />}
                {id
                  ? mutation.isPending
                    ? "Menghapus…"
                    : "Hapus latar belakang"
                  : mutation.isPending
                    ? "Removing…"
                    : "Remove background"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
