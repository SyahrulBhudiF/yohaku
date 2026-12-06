import { assert, describe, it } from "@effect/vitest"
import { unzipSync } from "fflate"
import { afterEach, beforeAll, expect, vi } from "vitest"

import { watermarkImage, watermarkImageBatch } from "@/features/image-watermark/process"
import type { WatermarkFormValues } from "@/libs/schemas/watermark"
import { decodeImage } from "@/libs/utils/image-codec"
import { watermarkFontSize, watermarkLogoWidth, watermarkPlacements } from "@/libs/utils/watermark"
import { initImageCodecs } from "../../support/image-codecs"
import { loadInlineWorker } from "../../support/inline-worker"

describe("watermark layout", () => {
  it("anchors a mark inside each corner and the center", () => {
    const base = {
      width: 1000,
      height: 800,
      markWidth: 100,
      markHeight: 50,
      rotation: 0,
    }
    const topLeft = watermarkPlacements({ ...base, position: "top-left" })
    const bottomRight = watermarkPlacements({ ...base, position: "bottom-right" })
    const center = watermarkPlacements({ ...base, position: "center" })

    assert.deepEqual(topLeft, [{ x: 82, y: 57, angle: 0 }])
    assert.deepEqual(bottomRight, [{ x: 918, y: 743, angle: 0 }])
    assert.deepEqual(center, [{ x: 500, y: 400, angle: 0 }])
  })

  it("covers the canvas with tiled marks at the requested angle", () => {
    const placements = watermarkPlacements({
      width: 1000,
      height: 800,
      markWidth: 100,
      markHeight: 50,
      position: "tiled",
      rotation: -30,
    })

    assert.isAbove(placements.length, 10)
    assert.isAtMost(placements.length, 400)
    assert.isTrue(placements.every((placement) => placement.angle === -30))
  })

  it("scales text and logos from the image width", () => {
    assert.strictEqual(watermarkFontSize(1000, 20), 50)
    assert.strictEqual(watermarkFontSize(10, 20), 12)
    assert.strictEqual(watermarkLogoWidth(1000, 20), 200)
  })
})

describe("watermark image process", () => {
  let Worker: Awaited<ReturnType<typeof loadInlineWorker>>

  beforeAll(async () => {
    await initImageCodecs()
    Worker = await loadInlineWorker(() => import("@/features/image-watermark/worker"))
  }, 60_000)

  afterEach(() => vi.unstubAllGlobals())

  const options = {
    type: "text",
    text: "  Proof  ",
    position: "center",
    opacity: 60,
    rotation: -30,
    size: 25,
    color: "black",
    format: "jpeg",
    quality: 90,
  } satisfies WatermarkFormValues

  const png = async (name: string, width = 80, height = 40, color = [0, 0, 0, 0]) => {
    const encode = (await import("@jsquash/png/encode")).default
    const bytes = new Uint8ClampedArray(width * height * 4)

    for (let offset = 0; offset < bytes.length; offset += 4) {
      bytes.set(color, offset)
    }

    return new File([await encode(new ImageData(bytes, width, height))], name, {
      type: "image/png",
    })
  }

  const installPlatform = () => {
    const drawText =
      vi.fn<
        (text: string, x: number, y: number, font: string, color: string, alpha: number) => void
      >()
    const drawLogo =
      vi.fn<
        (
          image: ImageData,
          x: number,
          y: number,
          width: number,
          height: number,
          alpha: number,
        ) => void
      >()
    const translate = vi.fn<(x: number, y: number) => void>()
    const rotate = vi.fn<(angle: number) => void>()

    vi.stubGlobal("Worker", Worker)
    vi.stubGlobal("createImageBitmap", async (blob: Blob) => {
      const image = await decodeImage(new Uint8Array(await blob.arrayBuffer()), "png")

      if (!image) throw new Error("PNG bitmap could not be decoded")

      return { width: image.width, height: image.height, close: () => {} }
    })
    // Keep the decoded pixels for the real encoder and capture the drawing
    // contract without trying to emulate browser font rasterization or blending.
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        pixels: ImageData | undefined

        getContext() {
          return {
            font: "",
            fillStyle: "",
            globalAlpha: 1,
            fillRect() {},
            save() {},
            restore() {},
            translate,
            rotate,
            measureText: () => ({ width: 36 }),
            fillText(text: string, x: number, y: number) {
              drawText(text, x, y, this.font, this.fillStyle, this.globalAlpha)
            },
            drawImage(source: { pixels: ImageData }, x: number, y: number, w: number, h: number) {
              drawLogo(source.pixels, x, y, w, h, this.globalAlpha)
            },
            putImageData: (image: ImageData) => {
              this.pixels = image
            },
            getImageData: () => this.pixels,
          }
        }
      },
    )

    return { drawText, drawLogo, translate, rotate }
  }

  it("draws trimmed text with the requested styling and exports an opaque JPEG", async () => {
    const canvas = installPlatform()
    const file = await png("portrait.v2.png")
    const output = await watermarkImage({ file, logo: null, options })
    const image = await decodeImage(new Uint8Array(await output.blob.arrayBuffer()), "jpeg")

    expect(canvas.translate).toHaveBeenCalledExactlyOnceWith(40, 20)
    expect(canvas.rotate).toHaveBeenCalledExactlyOnceWith(-Math.PI / 6)
    expect(canvas.drawText).toHaveBeenCalledExactlyOnceWith(
      "Proof",
      0,
      0,
      "600 12px sans-serif",
      "#000000",
      0.6,
    )
    expect(canvas.drawLogo).not.toHaveBeenCalled()
    expect(output).toMatchObject({
      fileName: "portrait.v2-watermarked.jpg",
      mimeType: "image/jpeg",
      width: 80,
      height: 40,
      inputBytes: file.size,
      bytes: output.blob.size,
    })
    expect(output.blob.type).toBe("image/jpeg")
    expect(image).toMatchObject({ width: 80, height: 40 })
    expect(Array.from(image!.data.subarray(0, 4))).toEqual([255, 255, 255, 255])
  })

  it("draws a decoded logo at the requested anchor and exports an alpha-capable PNG", async () => {
    const canvas = installPlatform()
    const file = await png("portrait.png")
    const logo = await png("logo.png", 4, 2, [240, 32, 16, 255])
    const output = await watermarkImage({
      file,
      logo,
      options: { ...options, type: "logo", position: "bottom-right", format: "png", rotation: 0 },
    })
    const image = await decodeImage(new Uint8Array(await output.blob.arrayBuffer()), "png")

    expect(canvas.translate).toHaveBeenCalledExactlyOnceWith(68, 33)
    expect(canvas.rotate).toHaveBeenCalledExactlyOnceWith(0)
    expect(canvas.drawLogo).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ width: 4, height: 2 }),
      -10,
      -5,
      20,
      10,
      0.6,
    )
    expect(Array.from(canvas.drawLogo.mock.calls[0]![0].data.subarray(0, 4))).toEqual([
      240, 32, 16, 255,
    ])
    expect(canvas.drawText).not.toHaveBeenCalled()
    expect(output.fileName).toBe("portrait-watermarked.png")
    expect(output.blob.type).toBe("image/png")
    expect(image).toMatchObject({ width: 80, height: 40 })
    expect(image?.data[3]).toBe(0)
  })

  it("exports both differently sized images using one logo and reports the rejected input", async () => {
    installPlatform()

    const wide = await png("wide.png", 80, 32)
    const tall = await png("tall.png", 40, 64)
    const invalid = new File(["invalid"], "broken.png", { type: "image/png" })
    const logo = await png("logo.png", 4, 2, [240, 32, 16, 255])
    const output = await watermarkImageBatch([wide, invalid, tall], {
      logo,
      options: { ...options, type: "logo", format: "png" },
    })
    const entries = unzipSync(new Uint8Array(await output.blob.arrayBuffer()))

    expect(output).toMatchObject({
      fileName: "watermarked-images.zip",
      completed: 2,
      failures: [{ index: 1, name: "broken.png" }],
    })
    expect(Object.keys(entries)).toEqual(["wide-watermarked.png", "tall-watermarked.png"])
    expect(await decodeImage(entries["wide-watermarked.png"]!, "png")).toMatchObject({
      width: 80,
      height: 32,
    })
    expect(await decodeImage(entries["tall-watermarked.png"]!, "png")).toMatchObject({
      width: 40,
      height: 64,
    })
  })

  it.each([
    ["blank text", { ...options, text: "  " }, "Enter watermark text."],
    ["a missing logo", { ...options, type: "logo" }, "Choose a logo image."],
  ] as const)(
    "rejects %s before reading the image or starting a worker",
    async (_case, values, message) => {
      const worker = vi.fn<() => void>()
      const file = new File([], "portrait.png", { type: "image/png" })
      const read = vi.spyOn(file, "arrayBuffer")

      vi.stubGlobal("Worker", worker)
      await expect(watermarkImage({ file, logo: null, options: values })).rejects.toMatchObject({
        _tag: "ImageProcessingError",
        message,
      })
      expect(worker).not.toHaveBeenCalled()
      expect(read).not.toHaveBeenCalled()
    },
  )

  it("rejects a corrupt PNG logo before drawing", async () => {
    const canvas = installPlatform()
    const file = await png("portrait.png")
    const validLogo = await png("logo.png", 4, 2)
    const logo = new File([validLogo.slice(0, 8)], "broken.png", { type: "image/png" })

    await expect(
      watermarkImage({ file, logo, options: { ...options, type: "logo" } }),
    ).rejects.toMatchObject({
      _tag: "ImageProcessingError",
      // The decoder throws for a truncated PNG, so the worker's outer catch
      // maps this case to the generic read error rather than its nullable-logo path.
      message: "Could not read this image.",
    })
    expect(canvas.drawLogo).not.toHaveBeenCalled()
    expect(canvas.drawText).not.toHaveBeenCalled()
  })
})
