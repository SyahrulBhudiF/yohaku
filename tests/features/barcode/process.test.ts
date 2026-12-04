import { encode as encodePng } from "@jsquash/png/codec/pkg/squoosh_png.js"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { generateBarcode, scanBarcodeImage } from "@/features/barcode/process"
import { MAX_BARCODE_IMAGE_PIXELS } from "@/libs/schemas/barcode"
import { decodeImage } from "@/libs/utils/image-codec"
import { initImageCodecs, makePng } from "../../support/image-codecs"
import { loadInlineWorker } from "../../support/inline-worker"

let Worker: Awaited<ReturnType<typeof loadInlineWorker>>

beforeAll(async () => {
  await initImageCodecs()
  Worker = await loadInlineWorker(() => import("@/features/barcode/worker"))
}, 60_000)

afterEach(() => vi.unstubAllGlobals())

// bwip-js writes its real bitmap into getImageData(). Use the synchronous
// WASM PNG encoder at the toDataURL seam to preserve those exact pixels.
class HTMLCanvasElement {
  width = 0
  height = 0
  private image: ImageData | undefined

  getContext() {
    return {
      setTransform: () => {},
      fillRect: () => {
        this.image = new ImageData(
          new Uint8ClampedArray(this.width * this.height * 4).fill(255),
          this.width,
          this.height,
        )
      },
      getImageData: () => this.image,
      putImageData: (image: ImageData) => {
        this.image = image
      },
    }
  }

  toDataURL(type: string) {
    if (type !== "image/png" || !this.image) throw new Error("Cannot export this canvas as PNG")

    const png = encodePng(Uint8Array.from(this.image.data), this.width, this.height, 8)

    return `data:${type};base64,${Buffer.from(png).toString("base64")}`
  }
}

const installScanner = (read: (file: File) => Promise<ImageData>) => {
  const close = vi.fn<() => void>()
  const draw = vi.fn<(x: number, y: number, width: number, height: number) => void>()

  vi.stubGlobal("Worker", Worker)
  vi.stubGlobal("createImageBitmap", async (file: File) => {
    const { data, width, height } = await read(file)

    return { data, width, height, close }
  })
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        let bitmap: ImageData

        return {
          drawImage: (source: ImageData, x: number, y: number, width: number, height: number) => {
            if (width !== source.width || height !== source.height) {
              throw new Error("The test canvas only supports drawing without scaling")
            }

            draw(x, y, width, height)
            bitmap = source
          },
          getImageData: () => bitmap,
        }
      }
    },
  )

  return { close, draw }
}

const readPng = async (file: File) => {
  const image = await decodeImage(new Uint8Array(await file.arrayBuffer()), "png")

  if (!image) throw new Error("PNG bitmap could not be decoded")

  return image
}

describe("barcode feature process", () => {
  it.each([
    ["code128", "  Yohaku-128  ", "Yohaku-128", "Code 128"],
    ["ean13", "490123456789", "4901234567894", "EAN-13"],
    ["upca", "03600029145", "036000291452", "UPC-A"],
  ] as const)(
    "generates %s SVG and a PNG that scans back to the normalized value",
    async (format, value, text, label) => {
      vi.stubGlobal("document", { createElement: () => new HTMLCanvasElement() })
      const { close, draw } = installScanner(readPng)
      const output = await generateBarcode({ format, value })

      expect(output).toMatchObject({ format, text, fileName: `yohaku-${format}-barcode` })
      expect(output.svgDataUrl).toMatch(/^data:image\/svg\+xml;charset=utf-8,/)
      expect(decodeURIComponent(output.svgDataUrl.split(",")[1]!)).toMatch(
        /<svg\b[^>]*>[\s\S]*<path\b[\s\S]*<\/svg>/,
      )
      expect(output.pngDataUrl).toMatch(/^data:image\/png;base64,/)

      const bytes = Uint8Array.from(Buffer.from(output.pngDataUrl.split(",")[1]!, "base64"))
      const file = new File([bytes], "barcode.png", { type: "image/png" })

      await expect(scanBarcodeImage(file)).resolves.toEqual({ format: label, text })
      expect(close).toHaveBeenCalledOnce()
      expect(draw).toHaveBeenCalledOnce()
    },
  )

  it("rejects an incorrect retail check digit before allocating a canvas", async () => {
    const createElement = vi.fn<() => void>()

    vi.stubGlobal("document", { createElement })
    await expect(
      generateBarcode({ format: "ean13", value: "4901234567890" }),
    ).rejects.toMatchObject({
      _tag: "BarcodeProcessingError",
      message: expect.stringContaining("The check digit should be 4."),
    })
    expect(createElement).not.toHaveBeenCalled()
  })

  it("distinguishes a readable blank PNG from an unreadable PNG", async () => {
    const { close } = installScanner(readPng)
    const blank = encodePng(new Uint8Array(64 * 64 * 4).fill(255), 64, 64, 8)
    const empty = new File([Uint8Array.from(blank)], "blank.png", { type: "image/png" })
    const broken = new File([Uint8Array.from(blank.slice(0, 8))], "broken.png", {
      type: "image/png",
    })

    await expect(scanBarcodeImage(empty)).rejects.toMatchObject({
      _tag: "BarcodeProcessingError",
      message: "No barcode was found. Try a clearer image with the full barcode visible.",
    })
    await expect(scanBarcodeImage(broken)).rejects.toMatchObject({
      _tag: "BarcodeProcessingError",
      message: "This image could not be read. Try a valid PNG, JPEG, WebP, AVIF, or GIF image.",
    })
    expect(close).toHaveBeenCalledOnce()
  })

  it("rejects pictures above the scan pixel limit before drawing and closes the bitmap", async () => {
    const { close, draw } = installScanner(
      async () =>
        new ImageData(new Uint8ClampedArray(0), MAX_BARCODE_IMAGE_PIXELS / 4000 + 1, 4000),
    )
    const file = new File([await makePng(1, 1)], "large.png", { type: "image/png" })

    await expect(scanBarcodeImage(file)).rejects.toMatchObject({
      _tag: "BarcodeProcessingError",
      message: "Images can be up to 24 megapixels.",
    })
    expect(draw).not.toHaveBeenCalled()
    expect(close).toHaveBeenCalledOnce()
  })
})
