import { assert, describe, it } from "@effect/vitest"
import { unzipSync } from "fflate"
import { beforeAll, expect } from "vitest"

import { generateFavicons } from "@/features/favicon/process"
import { MAX_FAVICON_BYTES } from "@/libs/schemas/favicon"
import { buildIco, buildWebManifest, fitImageOnSquare } from "@/libs/utils/favicon"
import { downscaleImageData } from "@/libs/utils/image-resize"
import { initImageCodecs, makePng } from "../../support/image-codecs"

beforeAll(initImageCodecs, 60_000)

describe("favicon helpers", () => {
  it("fits artwork inside a transparent square", () => {
    const source = new ImageData(new Uint8ClampedArray(4 * 2 * 4), 4, 2)

    for (let index = 0; index < source.data.length; index += 4) {
      source.data[index] = 255
      source.data[index + 3] = 255
    }

    const square = fitImageOnSquare(source, 4)

    assert.strictEqual(square.width, 4)
    assert.strictEqual(square.height, 4)
    assert.strictEqual(square.data[3], 0)
    assert.strictEqual(square.data[(1 * 4 + 1) * 4 + 3], 255)
  })

  it("averages thin strokes instead of dropping them when shrinking", () => {
    const side = 256
    const source = new ImageData(new Uint8ClampedArray(side * side * 4), side, side)

    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const value = (x + y) % 2 === 0 ? 255 : 0
        const index = (y * side + x) * 4

        source.data[index] = value
        source.data[index + 1] = value
        source.data[index + 2] = value
        source.data[index + 3] = 255
      }
    }

    const square = fitImageOnSquare(source, 16)
    let minimum = 255
    let maximum = 0

    for (let index = 0; index < square.data.length; index += 4) {
      minimum = Math.min(minimum, square.data[index]!)
      maximum = Math.max(maximum, square.data[index]!)
    }

    // A one-pixel checkerboard averages to half the light, not half the sRGB code.
    assert.isAtLeast(minimum, 180)
    assert.isAtMost(maximum, 196)
  })

  it("keeps colors of transparent edges from bleeding to black", () => {
    const source = new ImageData(new Uint8ClampedArray(2 * 2 * 4), 2, 2)

    source.data.set([255, 0, 0, 255], 0)

    const pixel = downscaleImageData(source, 1, 1).data

    assert.deepEqual(Array.from(pixel), [255, 0, 0, 64])
  })

  it("builds an ICO directory with byte offsets", () => {
    const ico = buildIco([
      { size: 16, png: new Uint8Array([1, 2, 3]) },
      { size: 32, png: new Uint8Array([4, 5]) },
    ])
    const view = new DataView(ico.buffer)

    assert.strictEqual(view.getUint16(2, true), 1)
    assert.strictEqual(view.getUint16(4, true), 2)
    assert.strictEqual(view.getUint32(6 + 8, true), 3)
    assert.strictEqual(view.getUint32(6 + 12, true), 6 + 32)
    assert.strictEqual(view.getUint32(6 + 16 + 12, true), 6 + 32 + 3)
  })

  it("writes a manifest with both Android icons", () => {
    const manifest = JSON.parse(buildWebManifest("My app")) as {
      name: string
      icons: ReadonlyArray<{ sizes: string }>
    }

    assert.strictEqual(manifest.name, "My app")
    assert.deepEqual(
      manifest.icons.map((icon) => icon.sizes),
      ["192x192", "512x512"],
    )
  })
})

describe("generateFavicons", () => {
  it("rejects unreadable artwork and enforces the input byte cap", async () => {
    const invalid = new File(["not an image"], "logo.png", { type: "image/png" })
    const tooLarge = new File([new Uint8Array(MAX_FAVICON_BYTES + 1)], "logo.png", {
      type: "image/png",
    })

    await expect(generateFavicons(invalid)).rejects.toMatchObject({ _tag: "ImageProcessingError" })
    await expect(generateFavicons(tooLarge)).rejects.toMatchObject({
      _tag: "FileTooLargeError",
      maxBytes: MAX_FAVICON_BYTES,
    })
  })

  it("creates the ICO, PNG sizes, manifest, snippet, and ZIP", async () => {
    const file = new File([await makePng(64, 48)], "logo.png", { type: "image/png" })
    const result = await generateFavicons(file)
    const zip = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))
    const names = Object.keys(zip).sort()

    assert.include(names, "favicon.ico")
    assert.include(names, "favicon-16x16.png")
    assert.include(names, "favicon-32x32.png")
    assert.include(names, "favicon-48x48.png")
    assert.include(names, "apple-touch-icon.png")
    assert.include(names, "android-chrome-192x192.png")
    assert.include(names, "android-chrome-512x512.png")
    assert.include(names, "site.webmanifest")
    assert.include(names, "favicon-snippet.html")
    assert.deepEqual(Array.from(zip["favicon.ico"]!.slice(0, 4)), [0, 0, 1, 0])
    assert.deepEqual(
      Array.from(zip["favicon-16x16.png"]!.slice(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    )
    assert.strictEqual(result.fileName, "logo-favicons.zip")
    assert.strictEqual(result.files.length, 9)
    assert.deepEqual(
      Array.from(new Uint8Array(await result.preview.arrayBuffer()).slice(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    )
  })
})
