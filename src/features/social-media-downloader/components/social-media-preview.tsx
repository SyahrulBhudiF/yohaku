import { useLocale } from "@/libs/stores/locale"

interface SocialMediaPreviewProps {
  readonly aspectRatio: number
  readonly embedUrl: string
  readonly title: string
}

export function SocialMediaPreview({ aspectRatio, embedUrl, title }: SocialMediaPreviewProps) {
  const id = useLocale((state) => state.locale === "id")

  return (
    <div
      className="w-full overflow-hidden rounded-xl bg-surface-container-low"
      style={{ aspectRatio: String(aspectRatio) }}
    >
      <iframe
        title={`${id ? "Pratinjau video" : "Video preview"}: ${title}`}
        src={embedUrl}
        className="size-full border-0"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}
