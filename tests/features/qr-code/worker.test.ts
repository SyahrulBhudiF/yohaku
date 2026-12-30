import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { generateQrCode } from "@/features/qr-code/process"
import { MAX_QR_IMAGE_PIXELS } from "@/libs/schemas/qr"
import { decodeImage } from "@/libs/utils/image-codec"
import { initImageCodecs } from "../../support/image-codecs"
import { initQr } from "../../support/qr"

type WorkerScope = {
  onmessage: ((event: { data: { file: File } }) => Promise<void>) | null
  postMessage: ReturnType<typeof vi.fn>
}

beforeAll(async () => {
  initQr()
  await initImageCodecs()
}, 60_000)
afterEach(() => vi.unstubAllGlobals())

const setupWorker = async (
  bitmap: { width: number; height: number; close: ReturnType<typeof vi.fn> },
  imageAt: (width: number, height: number) => ImageData | null,
) => {
  const scope: WorkerScope = { onmessage: null, postMessage: vi.fn<(message: unknown) => void>() }
  const draws = vi.fn<(...args: unknown[]) => void>()
  const sizes: [number, number][] = []
  const createBitmap = vi.fn<(file: File) => Promise<typeof bitmap>>().mockResolvedValue(bitmap)

  vi.stubGlobal("self", scope)
  vi.stubGlobal("createImageBitmap", createBitmap)
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      constructor(
        private width: number,
        private height: number,
      ) {
        sizes.push([width, height])
      }

      getContext() {
        const image = imageAt(this.width, this.height)

        return image ? { drawImage: draws, getImageData: () => image } : null
      }
    },
  )
  vi.resetModules()
  const { initQr: initWorkerQr } = await import("../../support/qr")

  initWorkerQr()
  await import("@/features/qr-code/worker")

  const file = new File(["image"], "image.png", { type: "image/png" })
  const run = async () => {
    expect(scope.onmessage).not.toBeNull()
    await scope.onmessage!({ data: { file } })
  }

  return { scope, draws, sizes, createBitmap, file, run }
}

const generatedImage = async (text: string) => {
  const generated = await generateQrCode({ text, format: "png" })
  const bytes = Uint8Array.from(Buffer.from(generated.dataUrl.split(",")[1]!, "base64"))
  const image = await decodeImage(bytes, "png")

  if (!image) throw new Error("Generated PNG could not be decoded")

  return image
}

describe("QR scan worker handler", () => {
  it("decodes pixels from a generated QR image and closes the bitmap", async () => {
    const text = "https://example.com/worker?source=yohaku"
    const image = await generatedImage(text)
    const bitmap = { width: image.width, height: image.height, close: vi.fn<() => void>() }
    const worker = await setupWorker(bitmap, () => image)

    await worker.run()

    expect(worker.createBitmap).toHaveBeenCalledExactlyOnceWith(worker.file)
    expect(worker.sizes).toEqual([[image.width, image.height]])
    expect(worker.draws).toHaveBeenCalledExactlyOnceWith(bitmap, 0, 0, image.width, image.height)
    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({ ok: true, data: text })
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it("reports no-code for blank pixels without retrying an unscaled image", async () => {
    const bitmap = { width: 64, height: 64, close: vi.fn<() => void>() }
    const image = new ImageData(new Uint8ClampedArray(64 * 64 * 4).fill(255), 64, 64)
    const worker = await setupWorker(bitmap, () => image)

    await worker.run()

    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({ ok: false, code: "no-code" })
    expect(worker.sizes).toEqual([[64, 64]])
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it("rejects over-limit dimensions before drawing and closes the bitmap", async () => {
    const bitmap = { width: MAX_QR_IMAGE_PIXELS + 1, height: 1, close: vi.fn<() => void>() }
    const worker = await setupWorker(bitmap, () => null)

    await worker.run()

    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      code: "too-large",
    })
    expect(worker.sizes).toEqual([])
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it("reports unreadable if bitmap creation fails", async () => {
    const bitmap = { width: 1, height: 1, close: vi.fn<() => void>() }
    const worker = await setupWorker(bitmap, () => null)

    worker.createBitmap.mockRejectedValue(new Error("decode failed"))

    await worker.run()

    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      code: "unreadable",
    })
    expect(bitmap.close).not.toHaveBeenCalled()
    expect(worker.sizes).toEqual([])
  })

  it("closes the bitmap when canvas access throws", async () => {
    const bitmap = { width: 64, height: 64, close: vi.fn<() => void>() }
    const worker = await setupWorker(bitmap, () => {
      throw new Error("canvas failed")
    })

    await worker.run()

    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      code: "unreadable",
    })
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it("reports no-code when the canvas context is unavailable", async () => {
    const bitmap = { width: 64, height: 64, close: vi.fn<() => void>() }
    const worker = await setupWorker(bitmap, () => null)

    await worker.run()

    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({ ok: false, code: "no-code" })
    expect(worker.draws).not.toHaveBeenCalled()
    expect(bitmap.close).toHaveBeenCalledOnce()
  })

  it("retries at original size after the scaled attempt fails", async () => {
    const text = "fallback QR"
    const qr = await generatedImage(text)
    const width = 2049
    const height = qr.height
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)

    for (let row = 0; row < height; row++) {
      pixels.set(qr.data.subarray(row * qr.width * 4, (row + 1) * qr.width * 4), row * width * 4)
    }

    const original = new ImageData(pixels, width, height)
    const bitmap = { width, height, close: vi.fn<() => void>() }
    const scaledHeight = Math.max(1, Math.round(height * Math.min(1, 2048 / width)))
    // Simulate a failed scaled canvas read; the original read contains real QR pixels.
    const worker = await setupWorker(bitmap, (w, h) =>
      w === width ? original : new ImageData(new Uint8ClampedArray(w * h * 4).fill(255), w, h),
    )

    await worker.run()

    expect(worker.sizes).toEqual([
      [2048, scaledHeight],
      [width, height],
    ])
    expect(worker.draws).toHaveBeenCalledTimes(2)
    expect(worker.scope.postMessage).toHaveBeenCalledExactlyOnceWith({ ok: true, data: text })
    expect(bitmap.close).toHaveBeenCalledOnce()
  })
})
