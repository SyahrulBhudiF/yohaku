import { afterEach, describe, expect, it, vi } from "vitest"

import { decodeImage } from "@/libs/utils/image-codec/decode"

const decodeJpeg = vi.hoisted(() =>
  vi.fn<
    (
      buffer: ArrayBuffer,
      options?: { readonly preserveOrientation?: boolean },
    ) => Promise<ImageData | null>
  >(),
)

vi.mock("@jsquash/jpeg/decode", () => ({ default: decodeJpeg }))

const image = { data: new Uint8ClampedArray([1, 2, 3, 255]), width: 1, height: 1 } as ImageData
const close = vi.fn<() => void>()
const getImageData = vi.fn<() => ImageData>(() => image)

const stubNativeDecode = () => {
  const createImageBitmap = vi.fn<
    (
      blob: Blob,
      options?: ImageBitmapOptions,
    ) => Promise<Pick<ImageBitmap, "width" | "height" | "close">>
  >(async () => ({ width: 1, height: 1, close }))

  vi.stubGlobal("createImageBitmap", createImageBitmap)
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        return {
          drawImage: vi.fn<(bitmap: ImageBitmap) => void>(),
          getImageData,
        }
      }
    },
  )

  return { createImageBitmap }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe("image decode fallback", () => {
  it("uses the native browser decoder when the Wasm JPEG decoder rejects", async () => {
    decodeJpeg.mockRejectedValueOnce(new Error("Unsupported color conversion request"))
    const { createImageBitmap } = stubNativeDecode()
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])

    const decoded = await decodeImage(bytes, "jpeg")

    expect(decoded).toBe(image)
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(Blob), {
      imageOrientation: "from-image",
    })
    expect(createImageBitmap.mock.calls[0]?.[0]?.type).toBe("image/jpeg")
    expect(close).toHaveBeenCalledTimes(1)
  })

  it("uses the native browser decoder when the Wasm JPEG decoder returns null", async () => {
    decodeJpeg.mockResolvedValueOnce(null)
    const { createImageBitmap } = stubNativeDecode()

    const decoded = await decodeImage(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), "jpeg")

    expect(decoded).toBe(image)
    expect(createImageBitmap).toHaveBeenCalledTimes(1)
  })

  it("keeps the decoder error when the browser cannot decode the bytes either", async () => {
    decodeJpeg.mockRejectedValueOnce(new Error("Decoding error"))
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn<() => Promise<never>>(async () => {
        throw new Error("InvalidStateError")
      }),
    )
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return { drawImage: vi.fn<() => void>(), getImageData }
        }
      },
    )

    await expect(decodeImage(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), "jpeg")).rejects.toThrow(
      "Decoding error",
    )
  })
})
