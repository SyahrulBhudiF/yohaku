import { inflateSync, unzlibSync } from "fflate"
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from "pdf-lib"

import { MAX_IMAGE_PIXELS } from "@/libs/schemas/image"
import { encodeImage } from "@/libs/utils/image-codec/encode"

export interface PdfImageRecompressionResult {
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly recompressed: number
}

type ImageColor = "gray" | "rgb"

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.slice().buffer as ArrayBuffer)

const numberOf = (dict: PDFDict, key: string): number | null => {
  const value = dict.lookup(PDFName.of(key))

  return value instanceof PDFNumber ? value.asNumber() : null
}

const isTrue = (dict: PDFDict, key: string): boolean => {
  const value = dict.lookup(PDFName.of(key))

  return value instanceof PDFBool ? value.asBoolean() : false
}

const filtersOf = (dict: PDFDict): ReadonlyArray<string> | null => {
  const value = dict.lookup(PDFName.of("Filter"))

  if (value === undefined) {
    return []
  }

  if (value instanceof PDFName) {
    return [value.decodeText()]
  }

  if (value instanceof PDFArray) {
    const names: Array<string> = []

    for (let index = 0; index < value.size(); index++) {
      const item = value.lookup(index)

      if (!(item instanceof PDFName)) {
        return null
      }

      names.push(item.decodeText())
    }

    return names
  }

  return null
}

const decodeParmsOf = (dict: PDFDict): PDFDict | undefined => {
  const value = dict.lookup(PDFName.of("DecodeParms"))

  if (value instanceof PDFDict) {
    return value
  }

  if (value instanceof PDFArray) {
    const first = value.lookup(0)

    if (first instanceof PDFDict) {
      return first
    }
  }

  return undefined
}

const colorSpaceOf = (dict: PDFDict): ImageColor | null => {
  const value = dict.lookup(PDFName.of("ColorSpace"))

  if (value instanceof PDFName) {
    const name = value.decodeText()

    if (name === "DeviceRGB" || name === "CalRGB") {
      return "rgb"
    }

    if (name === "DeviceGray" || name === "CalGray") {
      return "gray"
    }

    return null
  }

  if (value instanceof PDFArray) {
    const family = value.lookup(0)

    if (!(family instanceof PDFName)) {
      return null
    }

    const name = family.decodeText()

    if (name === "ICCBased") {
      const profile = value.lookup(1)

      if (profile instanceof PDFStream) {
        const channels = profile.dict.lookup(PDFName.of("N"))

        if (channels instanceof PDFNumber) {
          if (channels.asNumber() === 1) {
            return "gray"
          }

          if (channels.asNumber() === 3) {
            return "rgb"
          }
        }
      }

      return null
    }

    if (name === "CalRGB") {
      return "rgb"
    }

    if (name === "CalGray") {
      return "gray"
    }
  }

  return null
}

const hasIdentityDecode = (dict: PDFDict, color: ImageColor): boolean => {
  const value = dict.lookup(PDFName.of("Decode"))

  if (value === undefined) {
    return true
  }

  if (!(value instanceof PDFArray)) {
    return false
  }

  const components = color === "rgb" ? 3 : 1

  if (value.size() !== components * 2) {
    return false
  }

  for (let index = 0; index < components; index++) {
    const minimum = value.lookup(index * 2)
    const maximum = value.lookup(index * 2 + 1)

    if (
      !(minimum instanceof PDFNumber) ||
      !(maximum instanceof PDFNumber) ||
      minimum.asNumber() !== 0 ||
      maximum.asNumber() !== 1
    ) {
      return false
    }
  }

  return true
}

const paeth = (left: number, up: number, upLeft: number) => {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const upLeftDistance = Math.abs(estimate - upLeft)

  if (leftDistance <= upDistance && leftDistance <= upLeftDistance) {
    return left
  }

  return upDistance <= upLeftDistance ? up : upLeft
}

const undoPredictor = (
  data: Uint8Array,
  width: number,
  height: number,
  components: number,
  parms: PDFDict | undefined,
): Uint8Array | null => {
  const predictor = parms ? (numberOf(parms, "Predictor") ?? 1) : 1

  if (predictor === 1) {
    return data
  }

  const colors = parms ? (numberOf(parms, "Colors") ?? components) : components
  const columns = parms ? (numberOf(parms, "Columns") ?? width) : width
  const bits = parms ? (numberOf(parms, "BitsPerComponent") ?? 8) : 8

  if (bits !== 8 || colors !== components || columns !== width) {
    return null
  }

  const rowBytes = width * components

  if (predictor === 2) {
    if (data.length < rowBytes * height) {
      return null
    }

    const output = new Uint8Array(rowBytes * height)

    for (let y = 0; y < height; y++) {
      const rowStart = y * rowBytes

      for (let x = 0; x < width; x++) {
        for (let channel = 0; channel < components; channel++) {
          const index = rowStart + x * components + channel
          const left = x > 0 ? output[index - components]! : 0

          output[index] = (data[index]! + left) & 0xff
        }
      }
    }

    return output
  }

  if (predictor >= 10 && predictor <= 15) {
    const stride = rowBytes + 1

    if (data.length < stride * height) {
      return null
    }

    const output = new Uint8Array(rowBytes * height)

    for (let y = 0; y < height; y++) {
      const filter = data[y * stride]!
      const source = y * stride + 1
      const target = y * rowBytes
      const previous = target - rowBytes

      for (let x = 0; x < rowBytes; x++) {
        const raw = data[source + x]!
        const left = x >= components ? output[target + x - components]! : 0
        const up = y > 0 ? output[previous + x]! : 0
        const upLeft = y > 0 && x >= components ? output[previous + x - components]! : 0
        let value: number

        switch (filter) {
          case 0:
            value = raw
            break
          case 1:
            value = raw + left
            break
          case 2:
            value = raw + up
            break
          case 3:
            value = raw + ((left + up) >> 1)
            break
          case 4:
            value = raw + paeth(left, up, upLeft)
            break
          default:
            return null
        }

        output[target + x] = value & 0xff
      }
    }

    return output
  }

  return null
}

const toImageData = (
  raw: Uint8Array,
  width: number,
  height: number,
  color: ImageColor,
): ImageData | null => {
  const components = color === "rgb" ? 3 : 1
  const pixels = width * height

  if (raw.length < pixels * components) {
    return null
  }

  const rgba = new Uint8ClampedArray(pixels * 4)

  if (color === "rgb") {
    for (let index = 0, offset = 0; index < pixels; index++, offset += 3) {
      const target = index * 4

      rgba[target] = raw[offset]!
      rgba[target + 1] = raw[offset + 1]!
      rgba[target + 2] = raw[offset + 2]!
      rgba[target + 3] = 255
    }
  } else {
    for (let index = 0; index < pixels; index++) {
      const value = raw[index]!
      const target = index * 4

      rgba[target] = value
      rgba[target + 1] = value
      rgba[target + 2] = value
      rgba[target + 3] = 255
    }
  }

  return new ImageData(rgba, width, height)
}

const decodeJpeg = async (contents: Uint8Array): Promise<ImageData | null> => {
  try {
    const decode = (await import("@jsquash/jpeg/decode")).default

    return await decode(toArrayBuffer(contents))
  } catch {
    return null
  }
}

const decodeImageStream = async (
  stream: PDFRawStream,
  filters: ReadonlyArray<string>,
  color: ImageColor,
  width: number,
  height: number,
): Promise<ImageData | null> => {
  if (filters.length === 1 && filters[0] === "DCTDecode") {
    const image = await decodeJpeg(stream.contents)

    if (!image || image.width !== width || image.height !== height) {
      return null
    }

    return image
  }

  if (filters.length === 0 || (filters.length === 1 && filters[0] === "FlateDecode")) {
    let raw: Uint8Array

    if (filters.length === 0) {
      raw = stream.contents
    } else {
      try {
        raw = unzlibSync(stream.contents)
      } catch {
        try {
          raw = inflateSync(stream.contents)
        } catch {
          return null
        }
      }
    }

    const components = color === "rgb" ? 3 : 1
    const pixels = undoPredictor(raw, width, height, components, decodeParmsOf(stream.dict))

    return pixels ? toImageData(pixels, width, height, color) : null
  }

  return null
}

/**
 * Re-encodes embedded RGB and grayscale image XObjects as JPEG at the chosen
 * quality. Text, vectors, masks, and unsupported images stay untouched, and an
 * image is kept as-is when its re-encode would be larger.
 */
export const recompressPdfImages = async (
  bytes: Uint8Array<ArrayBuffer>,
  quality: number,
): Promise<PdfImageRecompressionResult> => {
  const document = await PDFDocument.load(bytes, { updateMetadata: false })
  const context = document.context
  const objects = context.enumerateIndirectObjects()
  const entries: Array<{
    readonly ref: PDFRef
    readonly stream: PDFRawStream
  }> = []
  const maskRefs = new Set<PDFRef>()

  for (const [ref, object] of objects) {
    if (!(object instanceof PDFRawStream)) {
      continue
    }

    const subtype = object.dict.lookup(PDFName.of("Subtype"))

    if (!(subtype instanceof PDFName) || subtype.decodeText() !== "Image") {
      continue
    }

    const softMask = object.dict.get(PDFName.of("SMask"))
    const mask = object.dict.get(PDFName.of("Mask"))

    if (softMask instanceof PDFRef) {
      maskRefs.add(softMask)
    }

    if (mask instanceof PDFRef) {
      maskRefs.add(mask)
    }

    entries.push({ ref, stream: object })
  }

  let recompressed = 0

  for (const { ref, stream } of entries) {
    if (maskRefs.has(ref)) {
      continue
    }

    const dict = stream.dict

    if (isTrue(dict, "ImageMask")) {
      continue
    }

    if (dict.lookup(PDFName.of("Mask")) instanceof PDFArray) {
      continue
    }

    const filters = filtersOf(dict)
    const color = colorSpaceOf(dict)
    const width = numberOf(dict, "Width")
    const height = numberOf(dict, "Height")
    const bits = numberOf(dict, "BitsPerComponent")

    if (
      filters === null ||
      color === null ||
      !hasIdentityDecode(dict, color) ||
      width === null ||
      height === null ||
      bits !== 8 ||
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width <= 0 ||
      height <= 0 ||
      width * height > MAX_IMAGE_PIXELS
    ) {
      continue
    }

    const image = await decodeImageStream(stream, filters, color, width, height)

    if (!image) {
      continue
    }

    let encoded: Uint8Array<ArrayBuffer>

    try {
      encoded = await encodeImage(image, "jpeg", quality)
    } catch {
      continue
    }

    if (encoded.byteLength >= stream.contents.byteLength) {
      continue
    }

    const nextDict = dict.clone(context)

    nextDict.set(PDFName.of("Width"), PDFNumber.of(width))
    nextDict.set(PDFName.of("Height"), PDFNumber.of(height))
    nextDict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"))
    nextDict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8))
    nextDict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"))
    nextDict.delete(PDFName.of("DecodeParms"))
    nextDict.delete(PDFName.of("Length"))
    context.assign(ref, PDFRawStream.of(nextDict, encoded))
    recompressed += 1
  }

  if (recompressed === 0) {
    return { bytes, recompressed: 0 }
  }

  const saved = await document.save()

  return { bytes: new Uint8Array(saved), recompressed }
}
