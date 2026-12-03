import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { decodeHeicPreview, decodeImage, measureHeic } from "@/libs/utils/image-codec/decode"
import { encodeImage } from "@/libs/utils/image-codec/encode"
import { initImageCodecs } from "../../../support/image-codecs"

const blueCorners = (image: ImageData | null) => {
  if (!image) return null

  const { data, width, height } = image
  const blue = (x: number, y: number) => data[(y * width + x) * 4 + 2]! > 200

  return [blue(20, 20), blue(width - 21, 20), blue(20, height - 21), blue(width - 21, height - 21)]
}

describe("HEIC decoding", () => {
  it("measures a real HEIC from container metadata", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../../support/fixtures/sample.heic", import.meta.url)),
    )

    expect(await measureHeic(bytes)).toEqual({ width: 160, height: 120 })
  })

  it("decodes a real HEIC container to RGBA pixels", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../../support/fixtures/sample.heic", import.meta.url)),
    )
    const image = await decodeImage(bytes, "heic")

    expect(image).not.toBeNull()

    if (!image) return

    expect(image.width).toBe(160)
    expect(image.height).toBe(120)
    expect(image.data.length).toBe(160 * 120 * 4)
    expect(Math.abs(image.data[0]! - 46)).toBeLessThanOrEqual(2)
    expect(Math.abs(image.data[1]! - 111)).toBeLessThanOrEqual(2)
    expect(Math.abs(image.data[2]! - 77)).toBeLessThanOrEqual(2)
    expect(image.data[3]).toBe(255)
  })

  it("decodes a HEIC preview through the fallback path", async () => {
    const bytes = new Uint8Array(
      readFileSync(new URL("../../../support/fixtures/sample.heic", import.meta.url)),
    )
    const image = await decodeHeicPreview(bytes)

    expect(image?.width).toBe(160)
    expect(image?.height).toBe(120)
  })

  it("keeps a mirrored HEIC's preview orientation when converting to JPEG", async () => {
    // The primary has red/green above blue/yellow and imir=0 (top-to-bottom flip).
    // Its smaller thumbnail has the display orientation baked into its pixels.
    const bytes = new Uint8Array(
      readFileSync(new URL("../../../support/fixtures/mirrored.heic", import.meta.url)),
    )
    const preview = await decodeHeicPreview(bytes)
    const image = await decodeImage(bytes, "heic")

    expect(preview).toMatchObject({ width: 128, height: 96 })
    expect(blueCorners(preview)).toEqual([true, false, false, false])
    expect(image).toMatchObject({ width: 160, height: 120 })

    await initImageCodecs()

    const jpeg = await encodeImage(image!, "jpeg", 90)

    expect(blueCorners(await decodeImage(jpeg, "jpeg"))).toEqual(blueCorners(preview))
  })
})
