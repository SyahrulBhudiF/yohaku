import { assert, describe, it } from "@effect/vitest"
import { unzipSync } from "fflate"
import { beforeAll } from "vitest"

import {
  compressImages,
  processImageSelection,
  type BatchImageRetained,
} from "@/features/image-tools/batch-process"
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
    const result = await processImageSelection("convert", {
      files,
      format: "jpeg",
      quality: 75,
      vectorPreset: "high",
    })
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
    const result = await processImageSelection("convert", {
      files,
      format: "jpeg",
      quality: 75,
      vectorPreset: "high",
    })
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

describe("batch image retry", () => {
  it("reuses earlier results and processes only the image that failed", async () => {
    const good = await entry("good", "good.png", 64)
    const bytes = await makePng(80)
    const flaky = new File([bytes], "flaky.png", { type: "image/png" })
    const read = flaky.arrayBuffer.bind(flaky)
    let reads = 0

    flaky.arrayBuffer = async () => {
      reads += 1

      if (reads === 1) throw new Error("Transient read failure")

      return read()
    }

    const flakyEntry: BatchImageInputFile = {
      id: "flaky",
      file: flaky,
      name: flaky.name,
      size: flaky.size,
    }
    const retained: Array<BatchImageRetained> = []
    const settled: Array<string> = []
    const started: Array<string> = []
    const first = await compressImages(
      { files: [good, flakyEntry], format: "webp", quality: 60 },
      {
        onStart: (id) => started.push(id),
        onPrepared: (item) => retained.push(item),
        onSettled: (id) => settled.push(id),
      },
    )

    assert.deepEqual(
      first.failures.map(({ id }) => id),
      ["flaky"],
    )

    const startedBeforeRetry = started.length
    const second = await compressImages(
      { files: [good, flakyEntry], format: "webp", quality: 60 },
      {
        retain: retained,
        onStart: (id) => started.push(id),
        onSettled: (id) => settled.push(id),
      },
    )
    const zip = unzipSync(new Uint8Array(await second.blob.arrayBuffer()))

    assert.deepEqual(Object.keys(zip), ["good-compressed.webp", "flaky-compressed.webp"])
    assert.deepEqual(second.failures, [])
    assert.deepEqual(started.slice(0, startedBeforeRetry).sort(), ["flaky", "good"])
    assert.deepEqual(started.slice(startedBeforeRetry), ["flaky"])
    assert.strictEqual(settled.filter((id) => id === "good").length, 1)
    assert.strictEqual(settled.filter((id) => id === "flaky").length, 2)
  })
})
