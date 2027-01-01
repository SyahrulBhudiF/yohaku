import { readFileSync } from "node:fs"

import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { vectorizeImage } from "@/libs/utils/image-vectorizer"
import { vectorizeRgba } from "@/libs/utils/vectorizer-wasm"
import "../../support/image-codecs"
import { initVectorizer } from "../../support/vectorizer"

initVectorizer()

describe("Blood vectorizer", () => {
  it("traces a solid image into a single coloured path", async () => {
    const pixels = new Uint8ClampedArray(16 * 12 * 4)

    for (let index = 0; index < 16 * 12; index++) {
      pixels[index * 4] = 20
      pixels[index * 4 + 1] = 120
      pixels[index * 4 + 2] = 220
      pixels[index * 4 + 3] = 255
    }

    const svg = await vectorizeRgba(pixels, 16, 12, "high")

    expect(svg).toContain('<svg width="16" height="12"')
    expect(svg).toContain('viewBox="0 0 16 12"')
    expect(svg).toContain("<path ")
    expect(svg).toContain('fill="rgb(20,120,220)"')
    expect(svg.endsWith("</svg>")).toBe(true)
  })

  it("omits invisible layers without filling transparent holes", async () => {
    const pixels = new Uint8ClampedArray(16 * 16 * 4).fill(255)

    for (let y = 4; y < 12; y++) {
      pixels.fill(0, (y * 16 + 4) * 4, (y * 16 + 12) * 4)
    }

    const svg = await vectorizeRgba(pixels, 16, 16, "high")

    expect(svg.match(/<path /g)).toHaveLength(1)
    expect(svg).toContain('opacity="1" fill-rule="evenodd"')
    expect(svg.match(/M/g)).toHaveLength(2)
  })

  it("keeps separate colours for the line preset and preserves alpha", async () => {
    const pixels = new Uint8ClampedArray(20 * 20 * 4)

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const offset = (y * 20 + x) * 4
        const dark = x < 10

        pixels[offset] = dark ? 10 : 250
        pixels[offset + 1] = dark ? 10 : 250
        pixels[offset + 2] = dark ? 10 : 250
        pixels[offset + 3] = dark ? 128 : 255
      }
    }

    const svg = await vectorizeRgba(pixels, 20, 20, "line")

    expect(svg).toContain('fill="rgb(10,10,10)"')
    expect(svg).toContain('opacity="0.502"')
    expect(svg).toContain('fill="rgb(250,250,250)"')
  })

  it("handles images with many unique alpha colors", async () => {
    const width = 256
    const height = 129
    const pixels = new Uint8ClampedArray(width * height * 4)
    const unique = new Set<number>()

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4
        const r = x
        const g = y * 2
        const b = (x + y) & 255
        const a = 255 - (x >> 1)

        pixels[offset] = r
        pixels[offset + 1] = g
        pixels[offset + 2] = b
        pixels[offset + 3] = a
        unique.add((r << 24) | (g << 16) | (b << 8) | a)
      }
    }

    expect(unique.size).toBeGreaterThan(32768)

    const svg = await vectorizeRgba(pixels, width, height, "balanced")

    expect(svg.startsWith('<svg width="256" height="129"')).toBe(true)
    expect(svg).toContain("<path ")
    expect(svg).toContain('opacity="')
    expect(svg.endsWith("</svg>")).toBe(true)

    const high = await vectorizeRgba(pixels, width, height, "high")

    expect(high).toBe(await vectorizeRgba(pixels, width, height, "high"))
    expect(high.match(/<path /g)?.length).toBeGreaterThan(1)

    const line = await vectorizeRgba(pixels, width, height, "line")

    expect(line.startsWith('<svg width="256" height="129"')).toBe(true)
    expect(line).toContain("<path ")
  })

  it("traces a HEIC source with the codec fallback", async () => {
    const file = new File(
      [
        new Uint8Array(
          readFileSync(new URL("../../support/fixtures/sample.heic", import.meta.url)),
        ),
      ],
      "sample.heic",
      { type: "image/heic" },
    )

    const image = await Effect.runPromise(vectorizeImage(file, "high"))

    expect(image.width).toBe(160)
    expect(image.height).toBe(120)
    expect(image.svg.startsWith('<svg width="160" height="120"')).toBe(true)
    expect(image.svg).toContain("<path ")
    expect(image.svg.endsWith("</svg>")).toBe(true)
  })
})
