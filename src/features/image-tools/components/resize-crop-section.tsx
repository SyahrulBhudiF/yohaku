import type { CropRect } from "@/libs/schemas/image"

import { ImageCropEditor } from "./image-crop-editor"

export function ResizeCropSection({
  id,
  src,
  sourceWidth,
  sourceHeight,
  crop,
  aspect,
  disabled,
  onChange,
}: {
  readonly id: boolean
  readonly src: string
  readonly sourceWidth: number
  readonly sourceHeight: number
  readonly crop: CropRect
  readonly aspect: number | null
  readonly disabled: boolean
  readonly onChange: (next: CropRect) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{id ? "Potong" : "Crop"}</span>
        <span className="text-xs text-muted-foreground">
          {id ? "Geser kotak atau tarik tepinya" : "Drag the box or a handle"}
        </span>
      </div>
      <ImageCropEditor
        src={src}
        sourceWidth={sourceWidth}
        sourceHeight={sourceHeight}
        crop={crop}
        aspect={aspect}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  )
}
