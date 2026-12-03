import { useConvertStore } from "../batch-store"
import { ImageTool } from "./image-tool"

export function ConvertPage() {
  return (
    <ImageTool
      mode="convert"
      useStore={useConvertStore}
      title="Convert image"
      description="Convert HEIC photos to JPG or change image formats, including SVG. Convert several images at once and download a ZIP. Everything runs in your browser."
      allowOriginalFormat={false}
      allowSvg
      actionLabel="Convert"
    />
  )
}
