import { decodeTiffWasm, encodeTiffWasm } from "@/libs/utils/tiff-wasm"

export const decodeTiff = async (buffer: ArrayBuffer): Promise<ImageData | null> => {
  const result = await decodeTiffWasm(new Uint8Array(buffer))

  if (!result) {
    return null
  }

  return new ImageData(
    new Uint8ClampedArray(result.rgba.buffer, result.rgba.byteOffset, result.rgba.byteLength),
    result.width,
    result.height,
  )
}

export const encodeTiff = async (image: ImageData): Promise<Uint8Array<ArrayBuffer>> => {
  return encodeTiffWasm(image.data, image.width, image.height)
}
