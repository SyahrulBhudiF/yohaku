import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { beforeAll } from "vitest"

import { ImageProcessor } from "@/infrastructure/services/image-processor"
import { encodeJpeg } from "@/libs/utils/image-codec/encode"
import { decodeGifAnimation, transcodeGif } from "@/libs/utils/image-codec/gif"
import { jpegComponents, jpegOrientation } from "@/libs/utils/image-codec/jpeg"
import { decodeWebpAnimation, isAnimatedWebp } from "@/libs/utils/image-codec/webp-animation"
import { makeAnimatedGif, parseWebpChunks } from "../../support/gif"
import { initImageCodecs, makePng } from "../../support/image-codecs"

beforeAll(initImageCodecs, 60_000)

const makeAnimatedWebp = async () => {
  const webp = await transcodeGif(await makeAnimatedGif(), "webp", 80)

  assert.isNotNull(webp)

  return webp!
}

const run = <A, E>(effect: Effect.Effect<A, E, ImageProcessor>) =>
  Effect.provide(effect, ImageProcessor.layer)

const makeOrientedJpeg = async (width: number, height: number, orientation: number) => {
  const encode = (await import("@jsquash/jpeg/encode")).default
  const data = new Uint8ClampedArray(width * height * 4).fill(180)
  const jpeg = new Uint8Array(await encode(new ImageData(data, width, height), { quality: 90 }))
  const payload = [
    0x45,
    0x78,
    0x69,
    0x66,
    0x00,
    0x00, // Exif\0\0
    0x49,
    0x49,
    0x2a,
    0x00,
    0x08,
    0x00,
    0x00,
    0x00, // TIFF header, little endian
    0x01,
    0x00, // one entry
    0x12,
    0x01,
    0x03,
    0x00,
    0x01,
    0x00,
    0x00,
    0x00,
    orientation,
    0x00,
    0x00,
    0x00, // tag 0x0112
    0x00,
    0x00,
    0x00,
    0x00, // no next IFD
  ]
  const length = payload.length + 2
  const app1 = [0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload]

  return new Uint8Array([0xff, 0xd8, ...app1, ...jpeg.subarray(2)])
}

describe("ImageProcessor", () => {
  it.effect("preserves RGBA pixels when encoding and optimizing PNG", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const pixels = new Uint8ClampedArray([
          255, 0, 20, 255, 10, 200, 30, 128, 5, 25, 240, 0, 70, 80, 90, 1, 11, 12, 13, 254, 255,
          255, 255, 255,
        ])
        const encoded = yield* processor.encode(new ImageData(pixels, 3, 2), "png", 20)
        const optimized = yield* processor.transcode(encoded, "png", 90)
        const decode = (yield* Effect.promise(() => import("@jsquash/png/decode"))).default
        const decoded = yield* Effect.promise(() => decode(encoded.buffer))
        const decodedOptimized = yield* Effect.promise(() => decode(optimized.data.buffer))

        assert.deepStrictEqual(
          Array.from(encoded.slice(0, 8)),
          [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        )
        assert.strictEqual(optimized.format, "png")

        for (const image of [decoded, decodedOptimized]) {
          assert.strictEqual(image.width, 3)
          assert.strictEqual(image.height, 2)
          assert.deepStrictEqual(image.data, pixels)
        }
      }),
    ),
  )

  it.effect("measures dimensions without encoding", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng(120, 80))
        const size = yield* processor.measure(input)

        assert.deepStrictEqual(size, { width: 120, height: 80 })
      }),
    ),
  )

  it.effect("downscales a transcode to the requested maximum side", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng(120, 80))
        const output = yield* processor.transcode(input, "jpeg", 80, 60)
        const size = yield* processor.measure(output.data)

        assert.deepStrictEqual(size, { width: 60, height: 40 })
      }),
    ),
  )

  it.effect("converts a png to webp and detects the result", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng())
        const output = yield* processor.transcode(input, "webp", 80)

        assert.strictEqual(output.format, "webp")
        assert.strictEqual(yield* processor.detectFormat(output.data), "webp")
      }),
    ),
  )

  it.effect("encodes avif", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng())
        const output = yield* processor.transcode(input, "avif", 60)

        assert.strictEqual(yield* processor.detectFormat(output.data), "avif")
      }),
    ),
  )

  it.effect("compresses a jpeg smaller at lower quality", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng(128, 128))
        const high = yield* processor.transcode(input, "jpeg", 95)
        const low = yield* processor.transcode(input, "jpeg", 20)

        assert.isTrue(low.data.byteLength < high.data.byteLength)
      }),
    ),
  )

  it.effect("detects avif whose major brand is mif1", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const bytes = new Uint8Array(24)

        new DataView(bytes.buffer).setUint32(0, 24)
        bytes.set(new TextEncoder().encode("ftyp"), 4)
        bytes.set(new TextEncoder().encode("mif1"), 8)
        bytes.set(new TextEncoder().encode("avif"), 16)

        assert.strictEqual(yield* processor.detectFormat(bytes), "avif")
      }),
    ),
  )

  it.effect("applies the jpeg exif orientation before encoding", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const jpeg = yield* Effect.promise(() => makeOrientedJpeg(40, 20, 6))
        const png = yield* processor.transcode(jpeg, "png", 90)
        const image = yield* Effect.promise(async () =>
          (await import("@jsquash/png/decode")).default(png.data.buffer),
        )

        assert.strictEqual(image.width, 20)
        assert.strictEqual(image.height, 40)
      }),
    ),
  )

  it.effect("fails with ImageProcessingError for non-image bytes", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const error = yield* Effect.flip(
          processor.detectFormat(new TextEncoder().encode("not an image")),
        )

        assert.strictEqual(error._tag, "ImageProcessingError")
      }),
    ),
  )

  it.effect("round-trips gif", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng(64, 48))
        const gif = yield* processor.transcode(input, "gif", 80)

        assert.strictEqual(yield* processor.detectFormat(gif.data), "gif")

        const png = yield* processor.transcode(gif.data, "png", 90)

        assert.strictEqual(yield* processor.detectFormat(png.data), "png")
      }),
    ),
  )

  it.effect("round-trips tiff", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makePng(64, 48))
        const tiff = yield* processor.transcode(input, "tiff", 80)

        assert.strictEqual(yield* processor.detectFormat(tiff.data), "tiff")

        const png = yield* processor.transcode(tiff.data, "png", 90)

        assert.strictEqual(yield* processor.detectFormat(png.data), "png")
      }),
    ),
  )
})

describe("GIF animation", () => {
  it("decodes every frame with its delay", async () => {
    const input = await makeAnimatedGif()
    const animation = await decodeGifAnimation(input)

    assert.isNotNull(animation)
    assert.lengthOf(animation!.frames, 3)
    assert.deepEqual(
      animation!.frames.map((frame) => frame.delayMs),
      [100, 100, 100],
    )
  })

  it.effect("keeps the animation when converting GIF to WebP", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const input = yield* Effect.promise(() => makeAnimatedGif())
        const output = yield* processor.transcode(input, "webp", 80)
        const chunks = parseWebpChunks(output.data)
        const header = chunks.find((chunk) => chunk.fourcc === "VP8X")
        const animationFrames = chunks.filter((chunk) => chunk.fourcc === "ANMF")

        assert.isDefined(header)
        assert.isTrue(((header?.data[0] ?? 0) & 0x02) !== 0)
        assert.lengthOf(animationFrames, 3)
      }),
    ),
  )
})

it.effect("keeps the animation when re-encoding GIF", () =>
  run(
    Effect.gen(function* () {
      const processor = yield* ImageProcessor
      const input = yield* Effect.promise(() => makeAnimatedGif())
      const output = yield* processor.transcode(input, "gif", 80)
      const animation = yield* Effect.promise(() => decodeGifAnimation(output.data))

      assert.isNotNull(animation)
      assert.lengthOf(animation!.frames, 3)
    }),
  ),
)

it.effect("converts a single-frame GIF to WebP", () =>
  run(
    Effect.gen(function* () {
      const processor = yield* ImageProcessor
      const input = yield* Effect.promise(() => makeAnimatedGif(1))
      const output = yield* processor.transcode(input, "webp", 80)

      assert.strictEqual(output.format, "webp")
      assert.strictEqual(yield* processor.detectFormat(output.data), "webp")
    }),
  ),
)

describe("Animated WebP", () => {
  it.effect("detects animation only when the VP8X flag is set", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const animated = yield* Effect.promise(makeAnimatedWebp)
        const png = yield* Effect.promise(() => makePng())
        const still = yield* processor.transcode(png, "webp", 80)

        assert.isTrue(isAnimatedWebp(animated))
        assert.isFalse(isAnimatedWebp(still.data))
      }),
    ),
  )

  it("decodes every frame with its delay", async () => {
    const animation = await decodeWebpAnimation(await makeAnimatedWebp())

    assert.isNotNull(animation)
    assert.lengthOf(animation!.frames, 3)
    assert.deepEqual(
      animation!.frames.map((frame) => frame.delayMs),
      [100, 100, 100],
    )
  })

  it.effect("keeps the animation when converting animated WebP to GIF", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const webp = yield* Effect.promise(makeAnimatedWebp)
        const gif = yield* processor.transcode(webp, "gif", 80)
        const animation = yield* Effect.promise(() => decodeGifAnimation(gif.data))

        assert.strictEqual(gif.format, "gif")
        assert.isNotNull(animation)
        assert.lengthOf(animation!.frames, 3)
        assert.deepEqual(
          animation!.frames.map((frame) => frame.delayMs),
          [100, 100, 100],
        )
      }),
    ),
  )

  it.effect("keeps the animation when re-encoding animated WebP", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const webp = yield* Effect.promise(makeAnimatedWebp)
        const output = yield* processor.transcode(webp, "webp", 60)
        const chunks = parseWebpChunks(output.data)
        const header = chunks.find((chunk) => chunk.fourcc === "VP8X")

        assert.isDefined(header)
        assert.isTrue(((header?.data[0] ?? 0) & 0x02) !== 0)
        assert.lengthOf(
          chunks.filter((chunk) => chunk.fourcc === "ANMF"),
          3,
        )
      }),
    ),
  )

  it.effect("uses the first frame for a still output", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const webp = yield* Effect.promise(makeAnimatedWebp)
        const png = yield* processor.transcode(webp, "png", 90)

        assert.strictEqual(png.format, "png")
        assert.strictEqual(yield* processor.detectFormat(png.data), "png")
      }),
    ),
  )

  it.effect("keeps a still WebP still when converting to GIF", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* ImageProcessor
        const png = yield* Effect.promise(() => makePng())
        const webp = yield* processor.transcode(png, "webp", 80)
        const gif = yield* processor.transcode(webp.data, "gif", 80)
        const animation = yield* Effect.promise(() => decodeGifAnimation(gif.data))

        assert.isNotNull(animation)
        assert.lengthOf(animation!.frames, 1)
      }),
    ),
  )
})

describe("JPEG orientation", () => {
  it("reads a non-default EXIF orientation", async () => {
    const rotated = await makeOrientedJpeg(40, 20, 6)

    assert.strictEqual(jpegOrientation(rotated), 6)
  })

  it("treats a JPEG without EXIF as upright", async () => {
    const encode = (await import("@jsquash/jpeg/encode")).default
    const data = new Uint8ClampedArray(16 * 16 * 4).fill(180)
    const jpeg = new Uint8Array(await encode(new ImageData(data, 16, 16), { quality: 90 }))

    assert.strictEqual(jpegOrientation(jpeg), 1)
  })

  it("treats malformed bytes as upright", () => {
    assert.strictEqual(jpegOrientation(new Uint8Array([0xff, 0xd8])), 1)
  })
})

describe("JPEG components", () => {
  it("reads RGB and grayscale component counts", async () => {
    const pixels = new Uint8ClampedArray(16 * 16 * 4).fill(180)
    const rgb = await encodeJpeg(new ImageData(pixels, 16, 16), 90)
    const gray = await encodeJpeg(new ImageData(pixels, 16, 16), 90, true)

    assert.strictEqual(jpegComponents(rgb), 3)
    assert.strictEqual(jpegComponents(gray), 1)
    assert.isNull(jpegComponents(new Uint8Array([0xff, 0xd8])))
  })
})
