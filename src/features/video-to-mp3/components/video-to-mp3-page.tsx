import { AudioLinesIcon, FileAudioIcon, FileVideoIcon } from "lucide-react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress"
import { ConversionResult } from "@/features/tools/components/conversion-result"
import { FileDropzone } from "@/features/document-tools/components/file-dropzone"
import { ToolPageHeader } from "@/features/tools/components/tool-page-header"
import { MAX_VIDEO_BYTES } from "@/libs/schemas/video"
import { useLocale } from "@/libs/stores/locale"
import { convertVideoToMp3Batch } from "../process"
import { useVideoToMp3 } from "../use-video-to-mp3"

export function VideoToMp3Page() {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const model = useVideoToMp3()
  const error = model.canceled ? null : (model.selectionError ?? model.convert.error?.message)

  return (
    <div lang={locale} className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <ToolPageHeader id="video-to-mp3" japanese="動画をMP3に変換">
        <h1 className="text-3xl font-normal tracking-tight">
          {id ? "Video ke MP3" : "Video to MP3"}
        </h1>
        <p className="text-muted-foreground">
          {id
            ? "Ambil audio dari video dan simpan sebagai MP3. Semua diproses di perangkat Anda."
            : "Extract the audio track from a video and save it as MP3. Processing stays on your device."}
        </p>
      </ToolPageHeader>
      <FileDropzone
        accept="video/*,audio/*,.mkv,.webm,.mov,.mp4,.m4v,.mp3,.wav,.ogg,.aac,.flac"
        file={model.file}
        icon={FileVideoIcon}
        helperText={
          id
            ? `Video atau audio · maksimal ${MAX_VIDEO_BYTES / 1024 / 1024} MB`
            : `Video or audio · up to ${MAX_VIDEO_BYTES / 1024 / 1024} MB`
        }
        onSelect={model.selectFile}
        onRemove={model.clear}
        convertBatch={convertVideoToMp3Batch}
      />
      <p className="text-sm text-muted-foreground">
        {id
          ? "Browser membaca file media dan mengonversinya ke MP3 di latar belakang. Untuk tautan publik YouTube, Instagram, atau Facebook, gunakan alat unduh media sosial."
          : "Uses your browser’s media decoders and a small WASM MP3 encoder in a worker. For public YouTube, Instagram, or Facebook links, use the separate media downloader."}
      </p>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-error-container p-3 text-sm text-on-error-container"
        >
          <ProcessingErrorMessage>{error}</ProcessingErrorMessage>
        </p>
      )}
      {model.convert.isPending && (
        <Progress
          value={Math.round(model.progress * 100)}
          aria-label={id ? "Progres konversi MP3" : "MP3 conversion progress"}
        >
          <ProgressLabel>{id ? "Mengambil audio…" : "Extracting audio…"}</ProgressLabel>
          <ProgressValue />
        </Progress>
      )}
      {model.file && !model.result && !model.convert.isPending && (
        <Button className="self-end" onClick={() => model.run(model.file!)}>
          <AudioLinesIcon />
          {id ? "Konversi ke MP3" : "Convert to MP3"}
        </Button>
      )}
      {model.convert.isPending && (
        <Button className="self-end" variant="secondary" onClick={model.cancel}>
          {id ? "Batalkan" : "Cancel"}
        </Button>
      )}
      {model.canceled && !model.convert.isPending && (
        <output className="block text-sm text-muted-foreground">
          {id
            ? "Konversi dibatalkan. File tetap dipilih."
            : "Conversion canceled. Your file is still selected."}
        </output>
      )}
      {model.result && (
        <ConversionResult
          url={model.result.url}
          fileName={model.result.fileName}
          inputBytes={model.result.inputBytes}
          outputBytes={model.result.outputBytes}
          detail="MP3 · 192 kbps"
        />
      )}
      {!model.file && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileAudioIcon aria-hidden="true" className="size-4" />
          <span>
            {id
              ? "MP4, MOV, WebM, MKV, MP3, WAV, dan format lain yang didukung browser"
              : "MP4, MOV, WebM, MKV, MP3, WAV and other browser-supported formats"}
          </span>
        </div>
      )}
    </div>
  )
}
