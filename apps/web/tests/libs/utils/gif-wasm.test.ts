import { beforeAll, describe, expect, it } from "vitest"

import { createGifDecoder, encodeGifImage } from "@/libs/utils/gif-wasm"
import { initGifCore } from "../../support/gif-core"

beforeAll(initGifCore)

const solid = (width: number, height: number, rgb: [number, number, number], alpha: number) => {
  const rgba = new Uint8ClampedArray(width * height * 4)

  for (let index = 0; index < width * height; index++) {
    rgba.set([rgb[0], rgb[1], rgb[2], alpha], index * 4)
  }

  return rgba
}

describe("Blood GIF core", () => {
  it("writes a transparent palette index for source alpha", async () => {
    const width = 4
    const height = 2
    const rgba = solid(width, height, [255, 0, 0], 255)

    for (let y = 0; y < height; y++) {
      for (let x = 2; x < width; x++) {
        rgba[(y * width + x) * 4 + 3] = 0
      }
    }

    const gif = await encodeGifImage(rgba, width, height, 16)
    const decoder = await createGifDecoder(gif)

    expect(decoder).not.toBeNull()

    try {
      const frame = decoder!.next()

      expect(frame).not.toBeNull()
      expect(frame!.rgba[(0 * width + 0) * 4 + 3]).toBe(255)
      expect(frame!.rgba[(0 * width + 1) * 4 + 3]).toBe(255)
      expect([...frame!.rgba.subarray(0, 4)]).toEqual([255, 0, 0, 255])
      expect(frame!.rgba[(0 * width + 2) * 4 + 3]).toBe(0)
      expect(frame!.rgba[(1 * width + 3) * 4 + 3]).toBe(0)
    } finally {
      decoder!.free()
    }
  })

  it("keeps fully opaque images opaque", async () => {
    const gif = await encodeGifImage(solid(4, 2, [40, 120, 200], 255), 4, 2, 8)
    const decoder = await createGifDecoder(gif)

    expect(decoder).not.toBeNull()

    try {
      const frame = decoder!.next()

      expect(frame).not.toBeNull()
      expect([...frame!.rgba.subarray(0, 4)]).toEqual([40, 120, 200, 255])
      expect(frame!.rgba[(4 * 2 - 1) * 4 + 3]).toBe(255)
    } finally {
      decoder!.free()
    }
  })
})
