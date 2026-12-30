import { readFileSync } from "node:fs"

import { assert, describe, it } from "@effect/vitest"
import { afterEach, beforeAll, expect, vi } from "vitest"

import { processImage, prepareImageFiles } from "@/features/image-tools/process"
import { removeImageBackground } from "@/features/image-tools/remove-background"
import { MAX_IMAGE_PIXELS } from "@/libs/schemas/image"
import { decodeImage } from "@/libs/utils/image-codec"
import initBackgroundRemoval from "@/libs/wasm/background-removal-core/background_removal_core.js"
import { initImageCodecs, makePng } from "../../support/image-codecs"
import { loadInlineWorker } from "../../support/inline-worker"

beforeAll(initImageCodecs, 60_000)

describe("processImage", () => {
  it("names the converted file after the chosen format", async () => {
    const file = new File([await makePng()], "photo.png", { type: "image/png" })
    const result = await processImage({ mode: "convert", file, format: "webp", quality: 80 })

    assert.strictEqual(result.fileName, "photo.webp")
    assert.strictEqual(result.mimeType, "image/webp")
    assert.strictEqual(result.originalBytes, file.size)
    assert.strictEqual(result.resultBytes, result.blob.size)
  })

  it("keeps the source format and marks compressed files", async () => {
    const file = new File([await makePng()], "photo.png", { type: "image/png" })
    const result = await processImage({ mode: "compress", file, format: undefined, quality: 60 })

    assert.strictEqual(result.fileName, "photo-compressed.png")
    assert.strictEqual(result.mimeType, "image/png")
    assert.isAtMost(result.resultBytes, result.originalBytes)
  })

  it("losslessly shrinks a palette PNG instead of expanding it to RGBA", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url)),
    )
    const file = new File([bytes], "palette.png", { type: "image/png" })
    const result = await processImage({ mode: "compress", file, format: undefined, quality: 20 })

    assert.strictEqual(result.fileName, "palette-compressed.png")
    assert.isBelow(result.resultBytes, bytes.byteLength)
  })

  it("keeps an already optimized file instead of inflating it", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../support/fixtures/palette-optimized.png", import.meta.url)),
    )
    const file = new File([bytes], "palette.png", { type: "image/png" })
    const result = await processImage({ mode: "compress", file, format: undefined, quality: 20 })

    assert.strictEqual(result.fileName, "palette-compressed.png")
    assert.strictEqual(result.resultBytes, bytes.byteLength)
    assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()), bytes)
  })

  it("accepts readable images and reports unreadable files", async () => {
    const image = new File([await makePng()], "photo.png", { type: "image/png" })
    const text = new File(["not an image"], "notes.txt", { type: "text/plain" })
    const result = await prepareImageFiles({
      files: [image, text],
      existingFileCount: 0,
      existingTotalBytes: 0,
    })

    assert.deepEqual(
      result.accepted.map((file) => file.name),
      ["photo.png"],
    )
    assert.deepEqual(result.errors, ["notes.txt is not a readable image."])
  })

  it("accepts HEIC input by its ISO-BMFF brand", async () => {
    const header = new Uint8Array(12)
    const view = new DataView(header.buffer)

    view.setUint32(0, header.length)
    header.set(new TextEncoder().encode("ftyp"), 4)
    header.set(new TextEncoder().encode("heic"), 8)

    const file = new File([header], "photo.heic", { type: "image/heic" })
    const result = await prepareImageFiles({
      files: [file],
      existingFileCount: 0,
      existingTotalBytes: 0,
    })

    assert.deepEqual(result.accepted, [file])
    assert.deepEqual(result.errors, [])
  })
})

describe("removeImageBackground", () => {
  let InlineWorker: Awaited<ReturnType<typeof loadInlineWorker>> | undefined

  afterEach(() => vi.unstubAllGlobals())

  const setupBackgroundRemovalRuntime = async () => {
    if (!InlineWorker) {
      await initBackgroundRemoval({
        module_or_path: readFileSync(
          new URL(
            "../../../src/libs/wasm/background-removal-core/background_removal_core_bg.wasm",
            import.meta.url,
          ),
        ),
      })

      InlineWorker = await loadInlineWorker(() => import("@/libs/utils/background-removal-worker"))
    }

    const encode = (await import("@jsquash/png/encode")).default
    const close = vi.fn<() => void>()

    vi.stubGlobal("Worker", InlineWorker)
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
      const image = await decodeImage(new Uint8Array(await blob.arrayBuffer()), "png")

      if (!image) throw new Error("PNG bitmap could not be decoded")

      return { image, width: image.width, height: image.height, close }
    })
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        private pixels: ImageData | undefined

        getContext() {
          return {
            drawImage: (bitmap: { image: ImageData }) => {
              this.pixels = bitmap.image
            },
            getImageData: () => this.pixels,
            putImageData: (image: ImageData) => {
              this.pixels = image
            },
          }
        }

        async convertToBlob({ type }: { type: string }) {
          if (!this.pixels) throw new Error("Canvas is empty")

          return new Blob([await encode(this.pixels)], { type })
        }
      },
    )

    return { encode, close }
  }

  it("exports a transparent PNG and preserves foreground disconnected from the border", async () => {
    const { encode, close } = await setupBackgroundRemovalRuntime()
    const width = 21
    const height = 21
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)

    for (let y = 7; y <= 13; y++) {
      for (let x = 7; x <= 13; x++) {
        if (x !== 10 || y !== 10) pixels.set([20, 40, 60, 255], (y * width + x) * 4)
      }
    }

    const file = new File([await encode(new ImageData(pixels, width, height))], "studio.v2.png", {
      type: "image/png",
    })
    const output = await removeImageBackground({ file })
    const image = await decodeImage(new Uint8Array(await output.blob.arrayBuffer()), "png")

    expect(output).toMatchObject({
      fileName: "studio.v2-transparent.png",
      mimeType: "image/png",
      width,
      height,
      inputBytes: file.size,
      bytes: output.blob.size,
    })
    expect(output.blob.type).toBe("image/png")
    expect(image).toMatchObject({ width, height })

    const pixel = (x: number, y: number) =>
      Array.from(image!.data.slice((y * width + x) * 4, (y * width + x) * 4 + 4))

    expect(pixel(0, 0)[3]).toBe(0)
    expect(pixel(10, 10)).toEqual([255, 255, 255, 255])
    expect(pixel(10, 9)).toEqual([20, 40, 60, 255])
    expect(pixel(7, 10)[3]).toBeGreaterThan(0)
    expect(pixel(7, 10)[3]).toBeLessThan(255)
    expect(close).toHaveBeenCalledTimes(3)
  })

  it("keeps border-touching subjects and light warm foregrounds intact through WASM", async () => {
    const { encode } = await setupBackgroundRemovalRuntime()
    const width = 24
    const height = 16
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    const shades = [
      [120, 20, 30, 255],
      [90, 10, 20, 255],
      [60, 5, 10, 255],
    ] as const

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < 10; x++) {
        pixels.set(shades[(x + y) % shades.length] ?? shades[0], (y * width + x) * 4)
      }
    }

    for (let y = 4; y < 12; y++) {
      for (let x = 10; x < 16; x++) {
        pixels.set([245, 225, 195, 255], (y * width + x) * 4)
      }
    }

    const file = new File([await encode(new ImageData(pixels, width, height))], "curtain.png", {
      type: "image/png",
    })
    const output = await removeImageBackground({ file })
    const image = await decodeImage(new Uint8Array(await output.blob.arrayBuffer()), "png")
    const alpha = (x: number, y: number) => image!.data[(y * width + x) * 4 + 3]

    expect(alpha(4, 8)).toBe(255)
    expect(alpha(13, 8)).toBe(255)
    expect(alpha(21, 8)).toBe(0)
  })

  it("rejects an over-limit bitmap before launching background removal", async () => {
    const close = vi.fn<() => void>()
    const worker = vi.fn<() => void>()

    vi.stubGlobal("Worker", worker)
    vi.stubGlobal("createImageBitmap", async () => ({
      width: 6000,
      height: MAX_IMAGE_PIXELS / 6000 + 1,
      close,
    }))

    const file = new File([await makePng(1, 1)], "large.png", { type: "image/png" })

    await expect(removeImageBackground({ file })).rejects.toMatchObject({
      _tag: "ImageProcessingError",
      message: `Use an image under ${MAX_IMAGE_PIXELS / 1_000_000} megapixels for background removal.`,
    })
    expect(close).toHaveBeenCalledOnce()
    expect(worker).not.toHaveBeenCalled()
  })
})
