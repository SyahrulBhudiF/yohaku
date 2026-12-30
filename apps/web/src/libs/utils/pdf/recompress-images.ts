import { inflateSync, unzlibSync } from "fflate"
import {
  decodePDFRawStream,
  PDFArray,
  PDFBool,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from "pdf-lib"

import { MAX_IMAGE_PIXELS } from "@/libs/schemas/image"
import { encodeJpeg } from "@/libs/utils/image-codec/encode"
import { decodePdfImage } from "@/libs/utils/pdf-image-wasm"

export interface PdfImageRecompressionResult {
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly recompressed: number
}

export type PdfImageColor = "gray" | "rgb"

export interface PdfImageDecodeParms {
  readonly predictor: number
  readonly colors: number
  readonly columns: number
  readonly bits: number
}

export interface PdfImagePalette {
  readonly hival: number
  readonly lookup: Uint8Array<ArrayBuffer>
}

export interface PdfImageTask {
  readonly contents: Uint8Array<ArrayBuffer>
  readonly filters: ReadonlyArray<string>
  readonly color: PdfImageColor
  readonly width: number
  readonly height: number
  readonly quality: number
  readonly decodeParms?: PdfImageDecodeParms | undefined
  readonly palette?: PdfImagePalette | undefined
}

export interface PdfImageRecompressionSession {
  readonly tasks: ReadonlyArray<PdfImageTask>
  readonly apply: (
    encoded: ReadonlyArray<Uint8Array<ArrayBuffer> | null>,
  ) => Promise<PdfImageRecompressionResult>
}

type ResolvedColorSpace =
  | { readonly kind: "direct"; readonly color: PdfImageColor }
  | {
      readonly kind: "indexed"
      readonly color: PdfImageColor
      readonly hival: number
      readonly lookup: Uint8Array
    }

const MIN_RECOMPRESS_STREAM_BYTES = 256

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.slice().buffer as ArrayBuffer)

const copyToTightUint8 = (bytes: Uint8Array): Uint8Array<ArrayBuffer> => {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength))

  copy.set(bytes)

  return copy
}

const bytesEqual = (left: Uint8Array, right: Uint8Array): boolean => {
  if (left.byteLength !== right.byteLength) {
    return false
  }

  for (let index = 0; index < left.byteLength; index++) {
    if (left[index] !== right[index]) {
      return false
    }
  }

  return true
}

const sampleHash = (bytes: Uint8Array): number => {
  let hash = 0x811c9dc5
  const length = bytes.byteLength
  const step = Math.max(1, length >> 8)

  for (let index = 0; index < length; index += step) {
    hash ^= bytes[index]!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }

  if (length > 0) {
    hash ^= bytes[length - 1]!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }

  return hash
}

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

const isSupportedFilterChain = (filters: ReadonlyArray<string>, indexed: boolean): boolean => {
  if (filters.length === 0) {
    return true
  }

  const last = filters[filters.length - 1]

  if (filters.length === 1) {
    return last === "FlateDecode" || (!indexed && last === "DCTDecode")
  }

  if (filters.length === 2) {
    const first = filters[0]
    const asciiWrapper = first === "ASCII85Decode" || first === "ASCIIHexDecode"

    if (last === "FlateDecode") {
      return asciiWrapper
    }

    if (last === "DCTDecode") {
      return !indexed && (asciiWrapper || first === "FlateDecode")
    }
  }

  return false
}

const decodeParmsOf = (dict: PDFDict, filterIndex: number): PDFDict | undefined => {
  const value = dict.lookup(PDFName.of("DecodeParms"))

  if (value instanceof PDFDict) {
    return value
  }

  if (value instanceof PDFArray) {
    const item = value.lookup(filterIndex)

    if (item instanceof PDFDict) {
      return item
    }
  }

  return undefined
}

const extractDecodeParms = (
  dict: PDFDict,
  filters: ReadonlyArray<string>,
  width: number,
  components: number,
): PdfImageDecodeParms | undefined => {
  if (filters.length === 0 || filters[filters.length - 1] !== "FlateDecode") {
    return undefined
  }

  const parms = decodeParmsOf(dict, filters.length - 1)

  if (!parms) {
    return undefined
  }

  const predictor = numberOf(parms, "Predictor") ?? 1

  if (predictor === 1) {
    return undefined
  }

  return {
    predictor,
    colors: numberOf(parms, "Colors") ?? components,
    columns: numberOf(parms, "Columns") ?? width,
    bits: numberOf(parms, "BitsPerComponent") ?? 8,
  }
}

const directColorSpaceOf = (value: unknown): PdfImageColor | null => {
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

    if (name === "DeviceRGB" || name === "CalRGB") {
      return "rgb"
    }

    if (name === "DeviceGray" || name === "CalGray") {
      return "gray"
    }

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
    }
  }

  return null
}

const lookupBytesOf = (value: unknown): Uint8Array | null => {
  if (value instanceof PDFString || value instanceof PDFHexString) {
    return value.asBytes()
  }

  if (value instanceof PDFRawStream) {
    try {
      const filter = value.dict.lookup(PDFName.of("Filter"))

      return filter ? decodePDFRawStream(value).decode() : value.contents
    } catch {
      return null
    }
  }

  return null
}

const colorSpaceOf = (dict: PDFDict): ResolvedColorSpace | null => {
  const value = dict.lookup(PDFName.of("ColorSpace"))
  const direct = directColorSpaceOf(value)

  if (direct !== null) {
    return { kind: "direct", color: direct }
  }

  if (value instanceof PDFArray) {
    const family = value.lookup(0)

    if (family instanceof PDFName && family.decodeText() === "Indexed" && value.size() >= 4) {
      const base = directColorSpaceOf(value.lookup(1))
      const hivalObj = value.lookup(2)
      const lookup = lookupBytesOf(value.lookup(3))

      if (base === null || !(hivalObj instanceof PDFNumber) || lookup === null) {
        return null
      }

      const hival = hivalObj.asNumber()
      const components = base === "rgb" ? 3 : 1

      if (!Number.isInteger(hival) || hival < 0 || hival > 255) {
        return null
      }

      if (lookup.byteLength < (hival + 1) * components) {
        return null
      }

      return { kind: "indexed", color: base, hival, lookup }
    }
  }

  return null
}

const hasIdentityDecode = (dict: PDFDict, colorSpace: ResolvedColorSpace): boolean => {
  const value = dict.lookup(PDFName.of("Decode"))

  if (value === undefined) {
    return true
  }

  if (!(value instanceof PDFArray)) {
    return false
  }

  if (colorSpace.kind === "indexed") {
    if (value.size() !== 2) {
      return false
    }

    const minimum = value.lookup(0)
    const maximum = value.lookup(1)

    return (
      minimum instanceof PDFNumber &&
      maximum instanceof PDFNumber &&
      minimum.asNumber() === 0 &&
      maximum.asNumber() === 255
    )
  }

  const components = colorSpace.color === "rgb" ? 3 : 1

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

const inflateBytes = (contents: Uint8Array): Uint8Array | null => {
  try {
    return unzlibSync(contents)
  } catch {
    try {
      return inflateSync(contents)
    } catch {
      return null
    }
  }
}

let scratchContext: PDFContext | null = null

const unwrapAsciiFilter = (contents: Uint8Array, filter: string): Uint8Array | null => {
  try {
    scratchContext ??= PDFContext.create()

    const dict = scratchContext.obj({ Filter: filter })

    return decodePDFRawStream(PDFRawStream.of(dict, contents)).decode()
  } catch {
    return null
  }
}

const decodeTaskImage = async (task: PdfImageTask): Promise<ImageData | null> => {
  const { filters, color, width, height, decodeParms, palette } = task
  let contents: Uint8Array = task.contents

  if (filters.length === 2) {
    const first = filters[0]!

    if (first === "ASCII85Decode" || first === "ASCIIHexDecode") {
      const unwrapped = unwrapAsciiFilter(contents, first)

      if (!unwrapped) {
        return null
      }

      contents = unwrapped
    } else if (first === "FlateDecode") {
      const inflated = inflateBytes(contents)

      if (!inflated) {
        return null
      }

      contents = inflated
    } else {
      return null
    }
  }

  const last = filters.length > 0 ? filters[filters.length - 1] : undefined

  if (last === "DCTDecode") {
    if (palette) {
      return null
    }

    try {
      const decode = (await import("@jsquash/jpeg/decode")).default
      const image = await decode(toArrayBuffer(contents))

      if (!image || image.width !== width || image.height !== height) {
        return null
      }

      return image
    } catch {
      return null
    }
  }

  if (last === undefined || last === "FlateDecode") {
    const rgba = await decodePdfImage({
      contents,
      compressed: last === "FlateDecode",
      width,
      height,
      color,
      ...(decodeParms === undefined ? {} : { decodeParms }),
      ...(palette === undefined ? {} : { palette }),
    })

    return rgba ? new ImageData(rgba, width, height) : null
  }

  return null
}

/**
 * Decodes and re-encodes a single extracted PDF image stream as JPEG.
 * Returns `null` if decoding fails or the re-encode is not smaller.
 */
export const recompressImageTask = async (
  task: PdfImageTask,
): Promise<Uint8Array<ArrayBuffer> | null> => {
  const image = await decodeTaskImage(task)

  if (!image) {
    return null
  }

  let encoded: Uint8Array<ArrayBuffer>

  try {
    encoded = await encodeJpeg(image, task.quality, task.color === "gray")
  } catch {
    return null
  }

  return encoded.byteLength < task.contents.byteLength ? encoded : null
}

interface TargetGroup {
  readonly task: PdfImageTask
  readonly targets: Array<{
    readonly ref: PDFRef
    readonly dict: PDFDict
  }>
}

const sameDecodeParms = (
  left: PdfImageDecodeParms | undefined,
  right: PdfImageDecodeParms | undefined,
): boolean =>
  left === right ||
  (left !== undefined &&
    right !== undefined &&
    left.predictor === right.predictor &&
    left.colors === right.colors &&
    left.columns === right.columns &&
    left.bits === right.bits)

const samePalette = (
  left: PdfImagePalette | undefined,
  right: PdfImagePalette | undefined,
): boolean =>
  left === right ||
  (left !== undefined &&
    right !== undefined &&
    left.hival === right.hival &&
    bytesEqual(left.lookup, right.lookup))

const sameTaskInput = (left: PdfImageTask, right: PdfImageTask): boolean =>
  left.width === right.width &&
  left.height === right.height &&
  left.color === right.color &&
  left.filters.length === right.filters.length &&
  left.filters.every((filter, index) => filter === right.filters[index]) &&
  sameDecodeParms(left.decodeParms, right.decodeParms) &&
  samePalette(left.palette, right.palette) &&
  bytesEqual(left.contents, right.contents)

/**
 * Parses a PDF and extracts deduplicated image recompression tasks, returning
 * an `apply` step that writes any smaller JPEGs back and serializes the PDF
 * without object streams (since qpdf repacks object streams right after).
 */
export const openPdfImageRecompression = async (
  bytes: Uint8Array<ArrayBuffer>,
  quality: number,
): Promise<PdfImageRecompressionSession | null> => {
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

  const groups: Array<TargetGroup> = []
  const buckets = new Map<string, Array<TargetGroup>>()

  for (const { ref, stream } of entries) {
    if (maskRefs.has(ref) || stream.contents.byteLength < MIN_RECOMPRESS_STREAM_BYTES) {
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
    const colorSpace = colorSpaceOf(dict)
    const width = numberOf(dict, "Width")
    const height = numberOf(dict, "Height")
    const bits = numberOf(dict, "BitsPerComponent")

    if (
      filters === null ||
      colorSpace === null ||
      !isSupportedFilterChain(filters, colorSpace.kind === "indexed") ||
      !hasIdentityDecode(dict, colorSpace) ||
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

    const components = colorSpace.kind === "indexed" ? 1 : colorSpace.color === "rgb" ? 3 : 1
    const decodeParms = extractDecodeParms(dict, filters, width, components)
    const palette =
      colorSpace.kind === "indexed"
        ? { hival: colorSpace.hival, lookup: copyToTightUint8(colorSpace.lookup) }
        : undefined
    const candidate: PdfImageTask = {
      contents: copyToTightUint8(stream.contents),
      filters,
      color: colorSpace.color,
      width,
      height,
      quality,
      ...(decodeParms === undefined ? {} : { decodeParms }),
      ...(palette === undefined ? {} : { palette }),
    }
    const bucketKey = `${width}x${height}:${colorSpace.color}:${filters.join(",")}:${stream.contents.byteLength}:${sampleHash(stream.contents)}`
    const bucket = buckets.get(bucketKey)
    const existing = bucket?.find((group) => sameTaskInput(group.task, candidate))

    if (existing) {
      existing.targets.push({ ref, dict })
    } else {
      const group: TargetGroup = { task: candidate, targets: [{ ref, dict }] }

      groups.push(group)

      if (bucket) {
        bucket.push(group)
      } else {
        buckets.set(bucketKey, [group])
      }
    }
  }

  if (groups.length === 0) {
    return null
  }

  return {
    tasks: groups.map((group) => group.task),
    apply: async (results) => {
      let recompressed = 0

      for (let index = 0; index < groups.length; index++) {
        const encoded = results[index]

        if (!encoded) {
          continue
        }

        const group = groups[index]!
        const { width, height, color } = group.task
        const colorName = PDFName.of(color === "gray" ? "DeviceGray" : "DeviceRGB")

        for (const { ref, dict } of group.targets) {
          const nextDict = dict.clone(context)

          nextDict.set(PDFName.of("Width"), PDFNumber.of(width))
          nextDict.set(PDFName.of("Height"), PDFNumber.of(height))
          nextDict.set(PDFName.of("ColorSpace"), colorName)
          nextDict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8))
          nextDict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"))
          nextDict.delete(PDFName.of("DecodeParms"))
          nextDict.delete(PDFName.of("Length"))
          context.assign(ref, PDFRawStream.of(nextDict, encoded))
          recompressed += 1
        }
      }

      if (recompressed === 0) {
        return { bytes, recompressed: 0 }
      }

      // Skip pure-JS object stream compression because qpdf repacks object
      // streams in WASM immediately after this pass.
      const saved = await document.save({ useObjectStreams: false })

      return { bytes: new Uint8Array(toArrayBuffer(saved)), recompressed }
    },
  }
}

/**
 * Re-encodes embedded RGB, grayscale, and indexed image XObjects as JPEG at the
 * chosen quality. Text, vectors, masks, and unsupported images stay untouched,
 * and an image is kept as-is when its re-encode would be larger.
 */
export const recompressPdfImages = async (
  bytes: Uint8Array<ArrayBuffer>,
  quality: number,
): Promise<PdfImageRecompressionResult> => {
  const session = await openPdfImageRecompression(bytes, quality)

  if (!session) {
    return { bytes, recompressed: 0 }
  }

  const results: Array<Uint8Array<ArrayBuffer> | null> = []

  for (const task of session.tasks) {
    results.push(await recompressImageTask(task))
  }

  return session.apply(results)
}
