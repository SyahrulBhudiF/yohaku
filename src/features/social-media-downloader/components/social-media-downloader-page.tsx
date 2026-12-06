import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import {
  AudioLinesIcon,
  CameraIcon,
  DownloadIcon,
  FileVideoIcon,
  LinkIcon,
  VideoIcon,
} from "lucide-react"
import { useState } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import {
  MAX_SOCIAL_MEDIA_AUDIO_BYTES,
  SocialMediaUrlFormSchema,
  type SocialMediaPlatform,
  type SocialMediaUrlFormValues,
} from "@/libs/schemas/social-media"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"
import {
  formatDuration,
  getSocialMediaEmbedUrl,
  parseSocialMediaUrl,
  videoExtension,
} from "../validation"
import { useSocialMediaDownloader } from "../use-social-media-downloader"
import { SocialMediaPreview } from "./social-media-preview"

const PLATFORM_LABELS: Record<SocialMediaPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
}

export function SocialMediaDownloaderPage() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const model = useSocialMediaDownloader()
  const [validationError, setValidationError] = useState<string | null>(null)
  const [mode, setMode] = useState<"video" | "mp3">("video")
  const form = useForm({
    defaultValues: { url: "" } as SocialMediaUrlFormValues,
    validators: { onChange: Schema.toStandardSchemaV1(SocialMediaUrlFormSchema) },
    listeners: {
      onChange: () => {
        model.reset()
        setValidationError(null)
      },
    },
    onSubmit: ({ value }) => {
      const parsed = parseSocialMediaUrl(value.url)

      if (!parsed.ok) {
        setValidationError(parsed.message)

        return
      }

      model.download.reset()
      setValidationError(null)
      setMode("video")
      model.resolve.mutate(parsed.url)
    },
  })
  const resolved = model.resolve.data
  const videoFormat = resolved?.videoFormat ?? null
  const audioFormat = resolved?.audioFormat ?? null
  const mergedVideo = resolved?.mergedVideo ?? null
  const previewFormat = videoFormat ?? mergedVideo?.video ?? null
  const previewUrl = resolved
    ? getSocialMediaEmbedUrl(resolved.platform, resolved.info.webpage_url)
    : null
  const result = model.download.data
  const fileResult = result?.kind === "file" ? result : null
  const error =
    validationError ?? model.resolve.error?.message ?? model.download.error?.message ?? null

  const selectedVideo = mode === "video" ? (videoFormat ?? mergedVideo?.video ?? null) : audioFormat
  const duration = formatDuration(resolved?.info.duration ?? null)
  const progressLabel =
    model.progress.phase === "convert"
      ? id
        ? "Mengonversi audio ke MP3…"
        : "Converting audio to MP3…"
      : model.progress.phase === "merge"
        ? id
          ? "Menggabungkan video dan audio…"
          : "Combining video and audio…"
        : id
          ? "Mengunduh media…"
          : "Downloading media…"
  const isPending = model.resolve.isPending || model.download.isPending

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="social-media-downloader" japanese="動画をダウンロード">
        <h1 className="text-3xl font-normal tracking-tight">
          {id
            ? "Unduh video YouTube, Instagram, dan Facebook"
            : "YouTube, Instagram & Facebook downloader"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Tempel tautan publik dari YouTube, Instagram, atau Facebook untuk menyimpan video atau mengambil audionya sebagai MP3. Media diteruskan melalui Yohaku dan diproses di browser Anda."
            : "Paste a public YouTube, Instagram, or Facebook link and save the video or extract an MP3. Media is streamed through Yohaku and processed in your browser."}
        </p>
      </ToolPageHeader>

      <Card>
        <CardContent className="pt-4">
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
          >
            <form.Field name="url">
              {(field) => (
                <label
                  htmlFor="social-media-url"
                  className="flex flex-col gap-2 text-sm font-medium"
                >
                  {id ? "Tautan video" : "Video link"}
                  <Input
                    id="social-media-url"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    placeholder="https://www.youtube.com/watch?v=…"
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.target.value)}
                    disabled={isPending}
                    aria-invalid={Boolean(validationError) || field.state.meta.errors.length > 0}
                    aria-describedby={
                      validationError || model.resolve.error ? "social-media-error" : undefined
                    }
                  />
                </label>
              )}
            </form.Field>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <VideoIcon aria-hidden="true" className="size-4" />
                <CameraIcon aria-hidden="true" className="size-4" />
                <span>
                  {id
                    ? "Video publik di YouTube, Instagram, dan Facebook"
                    : "Public YouTube, Instagram and Facebook videos"}
                </span>
              </div>
              <Button type="submit" disabled={isPending} aria-busy={isPending}>
                <LinkIcon />
                {model.resolve.isPending
                  ? id
                    ? "Memeriksa tautan…"
                    : "Reading link…"
                  : id
                    ? "Cari video"
                    : "Get video"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && (
        <p
          id="social-media-error"
          role="alert"
          className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
        </p>
      )}

      {resolved && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{resolved.info.title}</CardTitle>
            <CardDescription className="flex flex-wrap gap-x-3 gap-y-1">
              {resolved.info.uploader && <span>{resolved.info.uploader}</span>}
              {duration && <span>{duration}</span>}
              <span>{PLATFORM_LABELS[resolved.platform]}</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {previewUrl && (
              <SocialMediaPreview
                aspectRatio={
                  previewFormat?.video?.width && previewFormat.video.height
                    ? previewFormat.video.width / previewFormat.video.height
                    : 16 / 9
                }
                embedUrl={previewUrl}
                title={resolved.info.title}
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={mode === "video"}
                disabled={(!videoFormat && !mergedVideo) || model.download.isPending}
                onClick={() => setMode("video")}
                className={`flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${mode === "video" ? "border-primary bg-primary-container text-on-primary-container" : "border-outline bg-surface-container-low hover:bg-surface-container"}`}
              >
                <FileVideoIcon className="mt-0.5 size-5 shrink-0" />
                <span className="flex flex-col gap-1">
                  <span className="font-medium">{id ? "File video" : "Video file"}</span>
                  <span className="text-xs text-muted-foreground">
                    {videoFormat
                      ? `${videoExtension(videoFormat.container, videoFormat.mime_type).toUpperCase()}${videoFormat.video?.height ? ` · ${videoFormat.video.height}p` : ""}${videoFormat.filesize ? ` · ${formatBytes(videoFormat.filesize)}` : ""}`
                      : mergedVideo
                        ? `${mergedVideo.container.toUpperCase()}${mergedVideo.video.video?.height ? ` · ${mergedVideo.video.video.height}p` : ""} · video + audio`
                        : id
                          ? "Video tidak tersedia"
                          : "No video stream is available"}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-pressed={mode === "mp3"}
                disabled={!audioFormat || model.download.isPending}
                onClick={() => setMode("mp3")}
                className={`flex min-h-24 items-start gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${mode === "mp3" ? "border-primary bg-primary-container text-on-primary-container" : "border-outline bg-surface-container-low hover:bg-surface-container"}`}
              >
                <AudioLinesIcon className="mt-0.5 size-5 shrink-0" />
                <span className="flex flex-col gap-1">
                  <span className="font-medium">{id ? "Audio MP3" : "MP3 audio"}</span>
                  <span className="text-xs text-muted-foreground">
                    {audioFormat
                      ? `192 kbps${audioFormat.audio?.bitrate ? ` · ${id ? "sumber" : "source"} ${Math.round(audioFormat.audio.bitrate / 1000)} kbps` : ""}`
                      : id
                        ? "Audio tidak tersedia"
                        : "No audio stream is available"}
                  </span>
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {mode === "mp3" &&
                  (id
                    ? `Konversi ke MP3 mendukung media sumber hingga ${MAX_SOCIAL_MEDIA_AUDIO_BYTES / 1024 / 1024} MB.`
                    : `MP3 conversion uses up to ${MAX_SOCIAL_MEDIA_AUDIO_BYTES / 1024 / 1024} MB of source media.`)}
                {mode === "video" &&
                  !videoFormat &&
                  mergedVideo &&
                  (id
                    ? "Video dan audio yang terpisah digabungkan di browser Anda."
                    : "Separate video and audio streams are combined in your browser.")}
              </p>
              <Button
                disabled={!selectedVideo || model.download.isPending}
                onClick={() => {
                  if (resolved) void model.downloadTo(mode, resolved)
                }}
                aria-busy={model.download.isPending}
              >
                <DownloadIcon />
                {model.download.isPending
                  ? model.progress.phase === "convert"
                    ? id
                      ? "Mengonversi…"
                      : "Converting…"
                    : model.progress.phase === "merge"
                      ? id
                        ? "Menggabungkan…"
                        : "Combining…"
                      : id
                        ? "Mengunduh…"
                        : "Downloading…"
                  : mode === "mp3"
                    ? id
                      ? "Unduh MP3"
                      : "Download MP3"
                    : id
                      ? "Unduh video"
                      : "Download video"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {model.download.isPending && (
        <Progress
          value={Math.round(model.progress.progress * 100)}
          aria-label={progressLabel}
          aria-valuetext={progressLabel}
        >
          <ProgressLabel>{progressLabel}</ProgressLabel>
          <ProgressValue />
        </Progress>
      )}

      {result?.kind === "saved" && (
        <Card className="bg-tertiary-container text-on-tertiary-container">
          <CardContent className="pt-4">
            <p className="font-medium">{id ? "Video tersimpan" : "Video saved"}</p>
            <p className="mt-1 text-sm">
              {result.fileName} · {formatBytes(result.outputBytes)}
            </p>
          </CardContent>
        </Card>
      )}

      {fileResult && model.resultUrl && (
        <ConversionResult
          url={model.resultUrl}
          fileName={fileResult.fileName}
          inputBytes={fileResult.inputBytes}
          outputBytes={fileResult.outputBytes}
          detail={
            fileResult.fileName.endsWith(".mp3")
              ? "MP3 · 192 kbps"
              : id
                ? "File video"
                : "video file"
          }
        />
      )}

      <p className="rounded-xl bg-surface-container-low p-4 text-xs leading-relaxed text-muted-foreground">
        {id
          ? `Hanya unggahan publik yang didukung. Media pribadi, dengan batasan usia, atau yang diblokir di wilayah Anda tidak bisa diunduh. Unduh hanya konten milik Anda atau konten yang boleh Anda gunakan. Ukuran media sumber untuk konversi ke MP3 maksimal ${MAX_SOCIAL_MEDIA_AUDIO_BYTES / 1024 / 1024} MB.`
          : `Only public posts are supported; private, age-restricted, or region-blocked media will not work. Download only content you own or are allowed to use. MP3 conversion is limited to ${MAX_SOCIAL_MEDIA_AUDIO_BYTES / 1024 / 1024} MB of source media.`}
      </p>
    </div>
  )
}
