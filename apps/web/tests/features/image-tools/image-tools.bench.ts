import { beforeAll, test } from "vitest"

import { generateFavicons } from "@/features/favicon/process"
import { cleanImageMetadata } from "@/features/image-metadata/process"
import { processImage } from "@/features/image-tools/process"
import { resizeImage } from "@/features/image-tools/resize-process"
import { downscaleImageData, resizeImageData } from "@/libs/utils/image-resize"
import { initImageCodecs, makePng } from "../../support/image-codecs"

const result = (name: string) => ({ writeResult: `.amp/in/bench-imagetool-${name}.json` })
const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

const crcTable = (() => {
  const table = new Uint32Array(256)

  for (let index = 0; index < 256; index++) {
    let value = index

    for (let bit = 0; bit < 8; bit++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }

    table[index] = value >>> 0
  }

  return table
})()

const crc32 = (bytes: Uint8Array) => {
  let value = 0xffffffff

  for (const byte of bytes) {
    value = crcTable[(value ^ byte) & 0xff]! ^ (value >>> 8)
  }

  return (value ^ 0xffffffff) >>> 0
}

const pngWithTextChunk = (png: Uint8Array) => {
  const type = new TextEncoder().encode("tEXt")
  const data = new TextEncoder().encode("Comment\0Benchmark metadata")
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)

  view.setUint32(0, data.length)
  chunk.set(type, 4)
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))

  // Insert before the IEND chunk (12 bytes).
  const output = new Uint8Array(png.byteLength + chunk.byteLength)

  output.set(png.subarray(0, png.byteLength - 12), 0)
  output.set(chunk, png.byteLength - 12)
  output.set(png.subarray(png.byteLength - 12), png.byteLength - 12 + chunk.byteLength)

  return output
}

const jpegWithComment = (jpeg: Uint8Array) => {
  const comment = new TextEncoder().encode("Benchmark metadata")
  const segment = new Uint8Array(4 + comment.length)
  const view = new DataView(segment.buffer)

  segment[0] = 0xff
  segment[1] = 0xfe
  view.setUint16(2, comment.length + 2)
  segment.set(comment, 4)

  const output = new Uint8Array(jpeg.byteLength + segment.byteLength)

  output.set(jpeg.subarray(0, 2), 0)
  output.set(segment, 2)
  output.set(jpeg.subarray(2), 2 + segment.byteLength)

  return output
}

let sourceFile: File
let metadataPngFile: File
let metadataJpegFile: File
let faviconFile: File
let resizeSource: ImageData

beforeAll(async () => {
  await initImageCodecs()
  const sourcePng = await makePng(1200, 800)

  sourceFile = new File([sourcePng], "photo.png", { type: "image/png" })
  metadataPngFile = new File([pngWithTextChunk(sourcePng)], "metadata.png", {
    type: "image/png",
  })

  const decode = (await import("@jsquash/png/decode")).default
  const encodeJpeg = (await import("@jsquash/jpeg/encode")).default
  const decoded = await decode(sourcePng.buffer)

  if (!decoded) throw new Error("Could not decode the benchmark PNG.")

  const jpeg = new Uint8Array(await encodeJpeg(decoded, { quality: 85 }))

  metadataJpegFile = new File([jpegWithComment(jpeg)], "metadata.jpg", {
    type: "image/jpeg",
  })
  faviconFile = new File([await makePng(1024, 1024)], "app-icon.png", {
    type: "image/png",
  })

  const width = 2400
  const height = 1600
  const pixels = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4

      pixels[offset] = (x * 255) / width
      pixels[offset + 1] = (y * 255) / height
      pixels[offset + 2] = 140
      pixels[offset + 3] = 255
    }
  }

  resizeSource = new ImageData(pixels, width, height)
}, 120_000)

test("resizes image pixels", { timeout: 120_000 }, async ({ bench }) => {
  const fitOptions = {
    width: 1200,
    height: 800,
    mode: "fit" as const,
    crop: { x: 0, y: 0, width: 1, height: 1 },
    rotate: 0 as const,
    flipX: false,
    flipY: false,
  }

  await bench.compare(
    bench("bilinear resize · 2400 × 1600 → 1200 × 800", result("resize-pixels"), () =>
      resizeImageData(resizeSource, fitOptions),
    ),
    bench("area downscale · 2400 × 1600 → 600 × 400", result("downscale-pixels"), () =>
      downscaleImageData(resizeSource, 600, 400),
    ),
    bench("resize process · 1200 × 800 PNG → 600 × 400 WebP", result("resize-process"), () =>
      resizeImage({
        file: sourceFile,
        options: { ...fitOptions, width: 600, height: 400 },
        format: "webp",
        quality: 80,
      }),
    ),
    runOptions,
  )
})

test("compresses and cleans images", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("compress PNG · 1200 × 800", result("compress-png"), () =>
      processImage({ mode: "compress", file: sourceFile, format: undefined, quality: 80 }),
    ),
    bench("clean JPEG metadata · comment segment", result("metadata-jpeg"), () =>
      cleanImageMetadata(metadataJpegFile),
    ),
    bench("clean PNG metadata · tEXt chunk", result("metadata-png"), () =>
      cleanImageMetadata(metadataPngFile),
    ),
    runOptions,
  )
})

test("generates favicons", { timeout: 120_000 }, async ({ bench }) => {
  await bench("favicon package · 1024 × 1024 PNG → 6 icons + ZIP", result("favicons"), () =>
    generateFavicons(faviconFile),
  ).run(runOptions)
})
