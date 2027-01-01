import { test } from "vitest"

import { vectorizeRgba } from "@/libs/utils/vectorizer-wasm"
import { initVectorizer } from "../../support/vectorizer"

initVectorizer()

const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

const makePhoto = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  let state = 0x12345678

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const noise = ((state >>> 24) % 25) - 12
      const offset = (y * width + x) * 4

      pixels[offset] = clamp(40 + (x / width) * 180 + noise)
      pixels[offset + 1] = clamp(50 + (y / height) * 120 + noise)
      pixels[offset + 2] = clamp(80 + Math.sin((x + y) / 80) * 100 + noise)
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const makeTransparentGraphic = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  const center = (width - 1) / 2
  const centerY = (height - 1) / 2

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - center
      const dy = y - centerY
      const radius = Math.sqrt(dx * dx + dy * dy)
      const offset = (y * width + x) * 4

      if (radius < width * 0.42) {
        pixels[offset] = clamp(30 + (x / width) * 120)
        pixels[offset + 1] = clamp(110 + (y / height) * 80)
        pixels[offset + 2] = 220
        pixels[offset + 3] = radius < width * 0.2 ? 255 : 140
      }
    }
  }

  return pixels
}

// Mixed alpha with high entropy: 512 x 512 produces 261,861 unique RGBA colors,
// which sends quantization through the direct per-pixel path.
const makeMixedAlphaPhoto = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)
  let state = 0x9e3779b9

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const noise = (state >>> 24) - 128
      const offset = (y * width + x) * 4

      pixels[offset] = clamp(60 + (x / width) * 150 + noise)
      pixels[offset + 1] = clamp(70 + (y / height) * 110 + ((state >>> 16) & 63) - 31)
      pixels[offset + 2] = clamp(90 + Math.sin((x + y) / 60) * 90 + ((state >>> 8) & 31) - 15)
      pixels[offset + 3] = clamp(150 + Math.sin((x - y) / 90) * 80 + ((state >>> 4) & 7) * 2)
    }
  }

  return pixels
}

const makeFlatCard = (width: number, height: number) => {
  const pixels = new Uint8ClampedArray(width * height * 4)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4
      const margin = width * 0.08
      const inCard = x > margin && x < width - margin && y > margin && y < height - margin
      const inBar = inCard && y > height * 0.25 && y < height * 0.31 && x < width * 0.72

      pixels[offset] = inBar ? 34 : inCard ? 238 : 247
      pixels[offset + 1] = inBar ? 42 : inCard ? 235 : 244
      pixels[offset + 2] = inBar ? 58 : inCard ? 228 : 239
      pixels[offset + 3] = 255
    }
  }

  return pixels
}

const result = (name: string) => ({ writeResult: `.amp/in/bench-vectorizer-${name}.json` })
const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }

const photo512 = makePhoto(512, 512)
const photo1024 = makePhoto(1024, 1024)
const transparent512 = makeTransparentGraphic(512, 512)
const mixedAlpha512 = makeMixedAlphaPhoto(512, 512)
const flatCard512 = makeFlatCard(512, 512)

test("traces 1024 x 1024 photo presets", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("high", result("photo-1024-high"), () => vectorizeRgba(photo1024, 1024, 1024, "high")),
    bench("balanced", result("photo-1024-balanced"), () =>
      vectorizeRgba(photo1024, 1024, 1024, "balanced"),
    ),
    bench("line", result("photo-1024-line"), () => vectorizeRgba(photo1024, 1024, 1024, "line")),
    runOptions,
  )
})

test("traces 512 x 512 mixed-alpha photo presets", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("high", result("alpha-512-high"), () => vectorizeRgba(mixedAlpha512, 512, 512, "high")),
    bench("balanced", result("alpha-512-balanced"), () =>
      vectorizeRgba(mixedAlpha512, 512, 512, "balanced"),
    ),
    bench("line", result("alpha-512-line"), () => vectorizeRgba(mixedAlpha512, 512, 512, "line")),
    runOptions,
  )
})

test("traces 512 x 512 fixtures at High", { timeout: 120_000 }, async ({ bench }) => {
  await bench.compare(
    bench("photo", result("photo-512-high"), () => vectorizeRgba(photo512, 512, 512, "high")),
    bench("transparent", result("transparent-512-high"), () =>
      vectorizeRgba(transparent512, 512, 512, "high"),
    ),
    bench("flat card", result("card-512-high"), () => vectorizeRgba(flatCard512, 512, 512, "high")),
    runOptions,
  )
})
