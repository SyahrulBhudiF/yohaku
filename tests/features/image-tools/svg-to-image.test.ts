import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { convertSvgToImage } from "@/features/image-tools/svg-to-image-process"
import { MAX_SVG_BYTES, MAX_SVG_SIDE, type SvgOutputFormat } from "@/libs/schemas/svg-to-image"
import { decodeImage } from "@/libs/utils/image-codec"
import { initImageCodecs } from "../../support/image-codecs"

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="40"/>'
const svgFile = (source: string) => new File([source], "drawing.v2.svg", { type: "image/svg+xml" })

beforeAll(initImageCodecs, 60_000)
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Node has no HTML DOM. Model only the downstream XML parser/serializer and
// rasterizer observations; DOMPurify runs in unsupported mode (no sanitizing).
const installDom = ({
  parseError = false,
  href = null,
}: {
  parseError?: boolean
  href?: string | null
} = {}) => {
  const parse = vi.fn<(source: string, type: string) => void>()

  vi.stubGlobal("window", {
    document: { nodeType: 9, createElement: () => ({}) },
    Element: class {},
  })
  vi.stubGlobal(
    "DOMParser",
    class {
      parseFromString(source: string, type: string) {
        parse(source, type)

        return {
          documentElement: { nodeName: "svg" },
          querySelector: () => (parseError ? {} : null),
          querySelectorAll: (selector: string) =>
            selector === "*"
              ? [{ getAttribute: (name: string) => (name === "href" ? href : null) }]
              : [],
        }
      }
    },
  )
  vi.stubGlobal(
    "XMLSerializer",
    class {
      serializeToString() {
        return svg
      }
    },
  )

  return parse
}

const installCanvas = async (format: SvgOutputFormat) => {
  const drawImage = vi.fn<(image: unknown, x: number, y: number, w: number, h: number) => void>()
  const context = { drawImage }
  const encode =
    format === "webp"
      ? (await import("@jsquash/webp/encode")).default
      : (await import("@jsquash/png/encode")).default
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: vi.fn<(callback: (blob: Blob | null) => void, type: string, quality?: number) => void>(
      (callback) => {
        const { width, height } = canvas
        const pixels = new ImageData(new Uint8ClampedArray(width * height * 4), width, height)

        void encode(pixels).then(
          (bytes) => callback(new Blob([bytes], { type: `image/${format}` })),
          () => callback(null),
        )
      },
    ),
  }

  vi.stubGlobal("document", { createElement: () => canvas })
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = 20
      naturalHeight = 40
      onload: (() => void) | null = null

      set src(_url: string) {
        this.onload?.()
      }
    },
  )

  return { canvas, drawImage }
}

describe("SVG to image process", () => {
  it.each([
    ["png", undefined],
    ["webp", 0.75],
  ] as const)(
    "returns a decodable %s with aspect-ratio dimensions and output metadata",
    async (format, expectedQuality) => {
      const parse = installDom()
      const { canvas, drawImage } = await installCanvas(format)
      const file = svgFile(svg)
      const output = await convertSvgToImage({ file, format, width: 60, quality: 75 })
      const mimeType = `image/${format}`

      expect(output).toMatchObject({
        fileName: `drawing.v2.${format}`,
        mimeType,
        inputBytes: file.size,
        bytes: output.blob.size,
        width: 60,
        height: 120,
      })
      expect(output.blob.type).toBe(mimeType)
      expect(parse).toHaveBeenCalledExactlyOnceWith(svg, "image/svg+xml")
      expect(canvas.toBlob).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        mimeType,
        expectedQuality,
      )
      expect(drawImage).toHaveBeenCalledExactlyOnceWith(expect.anything(), 0, 0, 60, 120)
      expect(
        await decodeImage(new Uint8Array(await output.blob.arrayBuffer()), format),
      ).toMatchObject({
        width: 60,
        height: 120,
      })
    },
  )

  it("caps a tall SVG and rejects a PNG fallback for WebP while revoking the object URL", async () => {
    installDom()
    const { canvas } = await installCanvas("png")
    const create = vi.spyOn(URL, "createObjectURL")
    const revoke = vi.spyOn(URL, "revokeObjectURL")

    // The platform falls back to a PNG without allocating the full-size canvas in Node.
    canvas.toBlob.mockImplementation((callback) => callback(new Blob([], { type: "image/png" })))
    await expect(
      convertSvgToImage({ file: svgFile(svg), format: "webp", width: MAX_SVG_SIDE, quality: 80 }),
    ).rejects.toMatchObject({
      _tag: "SvgToImageError",
      message: "This browser could not encode WEBP. Try PNG instead.",
    })
    expect([canvas.width, canvas.height]).toEqual([MAX_SVG_SIDE / 2, MAX_SVG_SIDE])
    expect(revoke).toHaveBeenCalledExactlyOnceWith(create.mock.results[0]?.value)
  })

  it.each([
    ["empty", svgFile(""), "This file is empty."],
    [
      "oversized",
      new File([new Uint8Array(MAX_SVG_BYTES + 1)], "large.svg"),
      `SVG files can be at most ${MAX_SVG_BYTES / 1024 / 1024} MB.`,
    ],
    ["non-SVG", new File(["hello"], "notes.txt", { type: "text/plain" }), "Choose an SVG file."],
  ] as const)("rejects %s input before reading or rasterizing", async (_case, file, message) => {
    const read = vi.spyOn(file, "text")
    const create = vi.spyOn(URL, "createObjectURL")

    await expect(
      convertSvgToImage({ file, format: "png", width: 60, quality: 80 }),
    ).rejects.toMatchObject({
      _tag: "SvgToImageError",
      message,
    })
    expect(read).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it.each([
    ["XML parse errors", "<svg>", { parseError: true }, "This file is not a valid SVG image."],
    [
      "external references",
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/art.png"/></svg>',
      { href: "https://example.com/art.png" },
      "This SVG references an external file. Save a self-contained SVG and try again.",
    ],
  ] as const)(
    "rejects %s reported by the DOM before rasterizing",
    async (_case, source, dom, message) => {
      const parse = installDom(dom)
      const create = vi.spyOn(URL, "createObjectURL")

      await expect(
        convertSvgToImage({ file: svgFile(source), format: "png", width: 60, quality: 80 }),
      ).rejects.toMatchObject({
        _tag: "SvgToImageError",
        message,
      })
      expect(parse).toHaveBeenCalledExactlyOnceWith(source, "image/svg+xml")
      expect(create).not.toHaveBeenCalled()
    },
  )
})
