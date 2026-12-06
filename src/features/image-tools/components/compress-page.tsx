import { useLocale } from "@/libs/stores/locale"
import { useCompressStore } from "../batch-store"
import { ImageTool } from "./image-tool"

export function CompressPage() {
  const id = useLocale((state) => state.locale) === "id"

  return (
    <ImageTool
      mode="compress"
      useStore={useCompressStore}
      title={id ? "Kompres gambar" : "Compress image"}
      description={
        id
          ? "Perkecil ukuran file HEIC dan gambar lain dengan mengurangi kualitas atau mengganti formatnya. Semua diproses di browser Anda."
          : "Compress HEIC and other images by lowering quality or changing format. Everything runs in your browser."
      }
      allowOriginalFormat
      actionLabel={id ? "Kompres" : "Compress"}
    />
  )
}
