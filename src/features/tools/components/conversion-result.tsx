import { DownloadIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"

interface ConversionResultProps {
  readonly url: string
  readonly fileName: string
  readonly inputBytes: number
  readonly outputBytes: number
  readonly detail?: string
  readonly children?: ReactNode
}

export function ConversionResult({
  url,
  fileName,
  inputBytes,
  outputBytes,
  detail,
  children,
}: ConversionResultProps) {
  const lang = useLocale((state) => state.locale)
  const id = lang === "id"
  const download = `${id ? "Unduh" : "Download"} ${fileName}`

  return (
    <section
      lang={lang}
      aria-label={id ? "Hasil konversi" : "Conversion result"}
      className="rounded-xl bg-tertiary-container p-4 text-on-tertiary-container"
    >
      <output className="block font-medium">
        {id ? "File siap diunduh" : "Your file is ready"}
      </output>
      <p className="mt-1 text-sm">
        {formatBytes(inputBytes)} → {formatBytes(outputBytes)}
        {detail ? ` · ${detail}` : ""}
      </p>
      {children}
      <Button
        className="mt-3"
        render={<a href={url} download={fileName} aria-label={download} />}
        nativeButton={false}
      >
        <DownloadIcon aria-hidden="true" />
        {download}
      </Button>
    </section>
  )
}
