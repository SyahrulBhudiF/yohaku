import { ImageProcessingError } from "@/infrastructure/errors/image"

import { decodeImageCanvas } from "./image-decode"
import { removeBackgroundWasm } from "./background-removal-wasm"

const MAX_SIDE = 4096

const canvasToPng = (canvas: OffscreenCanvas | HTMLCanvasElement): Promise<Blob> => {
  if ("convertToBlob" in canvas) {
    return canvas.convertToBlob({ type: "image/png" })
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)

        return
      }

      reject(new ImageProcessingError({ message: "Could not encode the transparent PNG." }))
    }, "image/png")
  })
}

/** Removes a uniform studio background with the Blood/WASM matte. */
export const removeSolidBackground = async (file: File): Promise<Blob> => {
  const image = await decodeImageCanvas(file, MAX_SIDE)

  if (!image) {
    throw new ImageProcessingError({ message: "Could not read this image in this browser." })
  }

  const { canvas, context, data, width, height } = image
  const pixels = await removeBackgroundWasm(data, width, height)

  if (!pixels) {
    throw new ImageProcessingError({ message: "Could not run the background matte." })
  }

  // The wasm glue returns a fresh ArrayBuffer-backed view from `.slice()`.
  context.putImageData(new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)

  return canvasToPng(canvas)
}
