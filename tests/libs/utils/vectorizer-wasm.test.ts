import { describe, expect, it } from "vitest"

import { vectorizeRgba } from "@/libs/utils/vectorizer-wasm"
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
    expect(svg).toContain("<path ")
    expect(svg).toContain('fill="rgb(20,120,220)"')
    expect(svg.endsWith("</svg>")).toBe(true)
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
})
