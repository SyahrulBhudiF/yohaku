import { useLocale } from "@/libs/stores/locale"
import { useConvertStore } from "../batch-store"
import { ImageTool } from "./image-tool"

export function ConvertPage() {
  const id = useLocale((state) => state.locale) === "id"

  return (
    <ImageTool
      mode="convert"
      useStore={useConvertStore}
      title={id ? "Konversi gambar" : "Convert image"}
      description={
        id
          ? "Ubah foto HEIC ke JPG atau konversi gambar ke format lain, termasuk SVG. Konversi beberapa gambar sekaligus dan unduh hasilnya sebagai ZIP. Semua diproses di browser Anda."
          : "Convert HEIC photos to JPG or change image formats, including SVG. Convert several images at once and download a ZIP. Everything runs in your browser."
      }
      allowOriginalFormat={false}
      allowSvg
      actionLabel={id ? "Konversi" : "Convert"}
    />
  )
}
