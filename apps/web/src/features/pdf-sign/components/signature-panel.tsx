import { ImagePlusIcon } from "lucide-react"

import { Dropzone } from "@/components/dropzone"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { useLocale } from "@/libs/stores/locale"
import type { useSignPdf } from "../use-sign-pdf"
import { useSignatureDrawing } from "../use-signature-drawing"

export function SignaturePanel({ model }: { model: ReturnType<typeof useSignPdf> }) {
  const id = useLocale((state) => state.locale) === "id"
  const { canvas, drawn, draw, stop, clear, save } = useSignatureDrawing(
    (blob) => void model.addSignature(blob),
  )
  const active = model.placements.find((item) => item.id === model.selected)
  const horizontal = id ? "Posisi horizontal" : "Horizontal position"
  const vertical = id ? "Posisi vertikal" : "Vertical position"

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-surface-container-low p-4">
      <h2 className="text-lg font-medium">{id ? "Buat tanda tangan" : "Create a signature"}</h2>
      <p className="text-sm text-muted-foreground">
        {id ? "Gambar dengan mouse, pena, atau jari." : "Draw with a mouse, pen, or finger."}
      </p>
      <canvas
        ref={canvas}
        width={600}
        height={200}
        aria-label={id ? "Area untuk menggambar tanda tangan" : "Signature drawing area"}
        className="aspect-[3/1] w-full touch-none rounded-md bg-white ring-1 ring-outline"
        onPointerDown={draw}
        onPointerMove={draw}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <div className="flex gap-2">
        <Button variant="outline" disabled={!drawn} onClick={clear}>
          {id ? "Hapus" : "Clear"}
        </Button>
        <Button disabled={!drawn} onClick={save}>
          {id ? "Simpan gambar" : "Save drawing"}
        </Button>
      </div>
      <Dropzone
        icon={ImagePlusIcon}
        accept="image/png,image/jpeg,image/webp"
        compact
        label={id ? "Unggah gambar tanda tangan" : "Upload signature image"}
        hint={id ? "PNG, JPEG, atau WebP" : "PNG, JPEG or WebP"}
        onFiles={(files) => {
          const image = files[0]

          if (image) void model.addSignature(image)
        }}
      />
      {model.signatures.length > 0 && (
        <>
          <h3 className="font-medium">{id ? "Tanda tangan Anda" : "Your signatures"}</h3>
          <p className="text-sm text-muted-foreground">
            {id
              ? "Pilih tanda tangan untuk ditambahkan ke halaman ini."
              : "Select a signature to add to this page."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {model.signatures.map((signature, index) => (
              <button
                key={signature.id}
                type="button"
                disabled={!model.preview}
                onClick={() => model.place(signature)}
                aria-label={
                  id
                    ? `Tambahkan tanda tangan ${index + 1} ke halaman ${model.page}`
                    : `Add signature ${index + 1} to page ${model.page}`
                }
                className="h-16 overflow-hidden rounded-md bg-white p-1 ring-1 ring-outline hover:ring-primary"
              >
                <img src={signature.url} alt="" className="size-full object-contain" />
              </button>
            ))}
          </div>
        </>
      )}
      {active && (
        <>
          <h3 className="font-medium">{id ? "Tanda tangan terpilih" : "Selected signature"}</h3>
          <div className="flex flex-col gap-2">
            <span className="text-sm">{horizontal}</span>
            <Slider
              aria-label={horizontal}
              min={0}
              max={Math.max(0, 1 - active.width)}
              step={0.001}
              value={[active.x]}
              onValueChange={(value) =>
                model.update(active.id, {
                  x: Array.isArray(value) ? (value[0] ?? active.x) : value,
                })
              }
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm">{vertical}</span>
            <Slider
              aria-label={vertical}
              min={0}
              max={Math.max(0, 1 - active.height)}
              step={0.001}
              value={[active.y]}
              onValueChange={(value) =>
                model.update(active.id, {
                  y: Array.isArray(value) ? (value[0] ?? active.y) : value,
                })
              }
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm">{id ? "Ukuran" : "Size"}</span>
            <Slider
              aria-label={id ? "Ukuran" : "Size"}
              min={Math.min(0.05, active.width / active.height)}
              max={Math.min(1, active.width / active.height)}
              step={0.001}
              value={[active.width]}
              onValueChange={(value) =>
                model.resize(active, Array.isArray(value) ? (value[0] ?? active.width) : value)
              }
            />
          </div>
          <Button variant="outline" onClick={() => model.removePlacement(active.id)}>
            {id ? "Hapus tanda tangan" : "Remove signature"}
          </Button>
        </>
      )}
    </div>
  )
}
