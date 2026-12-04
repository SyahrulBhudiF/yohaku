import { assert, describe, it } from "@effect/vitest"
import { unzipSync } from "fflate"
import { beforeAll } from "vitest"

import { compressImages, processImageSelection } from "@/features/image-tools/batch-process"
import { BatchImageError } from "@/infrastructure/errors/image"
import type { BatchImageInputFile } from "@/libs/schemas/image"
import { decodeImage } from "@/libs/utils/image-codec"
import { initImageCodecs, makePng } from "../../support/image-codecs"

beforeAll(initImageCodecs, 60_000)

const entry = async (id: string, name: string, width?: number): Promise<BatchImageInputFile> => {
  const bytes = await makePng(width)

  return {
    id,
    file: new File([bytes], name, { type: "image/png" }),
    name,
    size: bytes.byteLength,
  }
}

describe("batch image compression", () => {
  it("rejects settings outside the Effect Schema contract", async () => {
    const files = [await entry("a", "photo.png")]
    const error = await compressImages({ files, format: "webp", quality: 0 }).then(
      () => null,
      (cause: unknown) => cause,
    )

    assert.ok(error instanceof BatchImageError)
    assert.strictEqual(error.message, "The batch settings are not valid.")
  })

  it("compresses images concurrently and streams a ZIP", async () => {
    const files = [await entry("a", "photo.png"), await entry("b", "photo.png")]
    const result = await compressImages({ files, format: "webp", quality: 60 })
    const bytes = new Uint8Array(await result.blob.arrayBuffer())

    assert.strictEqual(result.items.length, 2)
    assert.strictEqual(result.failures.length, 0)
    assert.strictEqual(result.items[0]?.fileName, "photo-compressed.webp")
    assert.strictEqual(result.items[1]?.fileName, "photo-compressed-2.webp")
    assert.strictEqual(result.fileName, "compressed-images.zip")
    assert.strictEqual(bytes[0], 0x50)
    assert.strictEqual(bytes[1], 0x4b)
  })
})

describe("batch image conversion", () => {
  it("avoids collisions with already numbered output names", async () => {
    const files = [
      await entry("a", "photo.png"),
      await entry("b", "photo-2.png"),
      await entry("c", "photo.png"),
    ]
    const result = await processImageSelection("convert", { files, format: "jpeg", quality: 75 })
    const zip = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

    assert.deepEqual(Object.keys(zip), ["photo.jpg", "photo-2.jpg", "photo-3.jpg"])
  })

  it("archives distinct conversions in selection order despite a failed image and duplicate names", async () => {
    const bad = new File(["Unreadable"], "broken.png", { type: "image/png" })
    const files = [
      await entry("a", "photo.png", 64),
      { id: "bad", file: bad, name: bad.name, size: bad.size },
      await entry("b", "photo.png", 91),
    ]
    const result = await processImageSelection("convert", { files, format: "jpeg", quality: 75 })
    const zip = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

    assert.strictEqual(result.fileName, "converted-images.zip")
    assert.deepEqual(Object.keys(zip), ["photo.jpg", "photo-2.jpg"])
    assert.strictEqual((await decodeImage(zip["photo.jpg"]!, "jpeg"))?.width, 64)
    assert.strictEqual((await decodeImage(zip["photo-2.jpg"]!, "jpeg"))?.width, 91)
    assert.ok("failures" in result)
    assert.deepEqual(
      result.items.map(({ id }) => id),
      ["a", "b"],
    )
    assert.deepEqual(
      result.failures.map(({ id }) => id),
      ["bad"],
    )
  })
})
