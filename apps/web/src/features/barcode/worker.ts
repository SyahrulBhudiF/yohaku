import { MAX_BARCODE_IMAGE_PIXELS } from "@/libs/schemas/barcode"
import { scanBarcodePixels } from "@/libs/utils/barcode-wasm"

// Scanning is O(pixels); cap the first pass and retry at full size only when
// the barcode was too small in the downscaled copy.
const MAX_SCAN_SIDE = 4_096

interface ScanRequest {
  readonly file: File
}

type ScanResponse =
  | { readonly ok: true; readonly format: string; readonly text: string }
  | {
      readonly ok: false
      readonly code: "too-large" | "unreadable" | "no-code"
    }

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ScanRequest>) => void) | null
  postMessage: (message: ScanResponse) => void
}

scope.onmessage = async ({ data }) => {
  let bitmap: ImageBitmap | undefined

  try {
    bitmap = await createImageBitmap(data.file)

    if (bitmap.width * bitmap.height > MAX_BARCODE_IMAGE_PIXELS) {
      scope.postMessage({ ok: false, code: "too-large" })

      return
    }

    const source = bitmap
    const scale = Math.min(1, MAX_SCAN_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const decodeAt = async (targetWidth: number, targetHeight: number) => {
      const canvas = new OffscreenCanvas(targetWidth, targetHeight)
      const context = canvas.getContext("2d", { willReadFrequently: true })

      if (!context) return null

      context.drawImage(source, 0, 0, targetWidth, targetHeight)
      const image = context.getImageData(0, 0, targetWidth, targetHeight)

      return scanBarcodePixels(image.data, image.width, image.height)
    }
    const decoded =
      (await decodeAt(width, height)) ??
      (scale < 1 ? await decodeAt(source.width, source.height) : null)

    if (!decoded) {
      scope.postMessage({ ok: false, code: "no-code" })

      return
    }

    scope.postMessage({ ok: true, ...decoded })
  } catch {
    scope.postMessage({ ok: false, code: "unreadable" })
  } finally {
    bitmap?.close()
  }
}
