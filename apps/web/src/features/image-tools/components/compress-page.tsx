import { useLocale } from "@/libs/stores/locale"
import { useCompressStore } from "../batch-store"
import { ImageTool } from "./image-tool"

export function CompressPage() {
  const id = useLocale((state) => state.locale) === "id"

  return (
    <ImageTool
      mode="compress"
      useStore={useCompressStore}
      title={id ? "Kompres gambar" : "Compress images"}
      description={
        id
          ? "Atur kualitas atau format untuk satu gambar atau hingga 100 gambar sekaligus. Unduh beberapa hasil dalam satu ZIP."
          : "Adjust quality or format for up to 100 images at once. Multiple images download together as a ZIP."
      }
      allowOriginalFormat
      actionLabel={id ? "Kompres" : "Compress"}
    />
  )
}
