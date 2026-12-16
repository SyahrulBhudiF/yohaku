import type { ImageResult } from "../store"
import { Checkerboard, ImageResultCard } from "./image-result-parts"

export function ResizeResultPreview({
  id,
  result,
  source,
}: {
  readonly id: boolean
  readonly result: ImageResult
  readonly source: { readonly width: number; readonly height: number } | null
}) {
  return (
    <ImageResultCard
      result={result}
      title={id ? "Gambar siap diunduh" : "Resized image ready"}
      description={`${source?.width ?? result.width}×${source?.height ?? result.height} → ${result.width}×${result.height}`}
    >
      <Checkerboard className="flex max-h-72 min-h-40 items-center justify-center">
        <img
          src={result.url}
          alt={
            id
              ? `Pratinjau ${result.fileName} setelah diubah ukurannya`
              : `Resized preview of ${result.fileName}`
          }
          className="max-h-72 w-full object-contain"
        />
      </Checkerboard>
    </ImageResultCard>
  )
}
