import jsQR from "jsqr"
import * as qrcode from "qrcode"
import { beforeAll, describe, expect, it } from "vitest"

import { generateQrImage, scanQrPixels } from "@/libs/utils/qr-wasm"
import { initImageCodecs } from "../../support/image-codecs"
import { initQr } from "../../support/qr"

beforeAll(async () => {
  initQr()
  await initImageCodecs()
}, 60_000)

const decodePng = async (png: Uint8Array) => {
  const decode = (await import("@jsquash/png/decode")).default

  return decode(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer)
}

const rotate = (image: ImageData, degrees: number): ImageData => {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const side = Math.ceil(Math.hypot(image.width, image.height)) + 8
  const out = new Uint8ClampedArray(side * side * 4).fill(255)
  const cx = image.width / 2
  const cy = image.height / 2
  const ox = side / 2
  const oy = side / 2

  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const dx = x - ox
      const dy = y - oy
      const sx = dx * cos + dy * sin + cx
      const sy = -dx * sin + dy * cos + cy

      if (sx >= 0 && sy >= 0 && sx < image.width - 1 && sy < image.height - 1) {
        const x0 = Math.floor(sx)
        const y0 = Math.floor(sy)
        const fx = sx - x0
        const fy = sy - y0
        const to = (y * side + x) * 4

        for (let channel = 0; channel < 3; channel++) {
          const at = (px: number, py: number) =>
            image.data[(py * image.width + px) * 4 + channel] ?? 255
          const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
          const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx

          out[to + channel] = Math.round(top * (1 - fy) + bottom * fy)
        }

        out[to + 3] = 255
      }
    }
  }

  return new ImageData(out, side, side)
}

const solveHomography = (
  srcX: ReadonlyArray<number>,
  srcY: ReadonlyArray<number>,
  dstX: ReadonlyArray<number>,
  dstY: ReadonlyArray<number>,
) => {
  const matrix = Array.from({ length: 8 }, () => new Array<number>(9).fill(0))

  for (let i = 0; i < 4; i++) {
    const x = srcX[i]!
    const y = srcY[i]!
    const u = dstX[i]!
    const v = dstY[i]!

    matrix[i * 2] = [x, y, 1, 0, 0, 0, -u * x, -u * y, u]
    matrix[i * 2 + 1] = [0, 0, 0, x, y, 1, -v * x, -v * y, v]
  }

  for (let col = 0; col < 8; col++) {
    let pivot = col

    for (let row = col + 1; row < 8; row++) {
      if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row
    }

    ;[matrix[col], matrix[pivot]] = [matrix[pivot]!, matrix[col]!]
    const divisor = matrix[col]![col]!

    for (let c = col; c < 9; c++) matrix[col]![c] = matrix[col]![c]! / divisor

    for (let row = 0; row < 8; row++) {
      if (row === col) continue
      const factor = matrix[row]![col]!

      for (let c = col; c < 9; c++) matrix[row]![c] = matrix[row]![c]! - factor * matrix[col]![c]!
    }
  }

  return matrix.map((row) => row[8]!)
}

const warpPerspective = (image: ImageData, width: number, height: number): ImageData => {
  const quadX = [50, 430, 410, 35]
  const quadY = [40, 75, 440, 410]
  const srcX = [0, image.width, image.width, 0]
  const srcY = [0, 0, image.height, image.height]
  const h = solveHomography(quadX, quadY, srcX, srcY)
  const out = new Uint8ClampedArray(width * height * 4).fill(255)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const denominator = h[6]! * x + h[7]! * y + 1
      const sx = (h[0]! * x + h[1]! * y + h[2]!) / denominator
      const sy = (h[3]! * x + h[4]! * y + h[5]!) / denominator

      if (sx < 0 || sy < 0 || sx >= image.width - 1 || sy >= image.height - 1) continue
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const fx = sx - x0
      const fy = sy - y0
      const to = (y * width + x) * 4

      for (let channel = 0; channel < 3; channel++) {
        const at = (px: number, py: number) =>
          image.data[(py * image.width + px) * 4 + channel] ?? 255
        const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx
        const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx

        out[to + channel] = Math.round(top * (1 - fy) + bottom * fy)
      }
    }
  }

  return new ImageData(out, width, height)
}

const invert = (image: ImageData): ImageData => {
  const data = new Uint8ClampedArray(image.data.length)

  for (let index = 0; index < data.length; index += 4) {
    data[index] = 255 - (image.data[index] ?? 0)
    data[index + 1] = 255 - (image.data[index + 1] ?? 0)
    data[index + 2] = 255 - (image.data[index + 2] ?? 0)
    data[index + 3] = 255
  }

  return new ImageData(data, image.width, image.height)
}

describe("QR encoder oracle", () => {
  it("generates PNGs that jsQR decodes", async () => {
    const cases = [
      "https://example.com/qr?source=yohaku",
      "hello",
      "Yohaku 余白",
      "x".repeat(200),
      "y".repeat(1200),
    ]

    for (const text of cases) {
      const png = await generateQrImage(text, false)
      const image = await decodePng(png)

      expect(jsQR(image.data, image.width, image.height)?.data).toBe(text)
    }
  })

  it("renders an SVG", async () => {
    const svg = new TextDecoder().decode(await generateQrImage("hello", true))

    expect(svg).toMatch(/^<svg\b[^>]*>[\s\S]*<path\b[\s\S]*<\/svg>$/)
  })
})

describe("QR decoder oracle", () => {
  it("reads qrcode-generated codes across error correction levels and modes", async () => {
    const cases = [
      ["https://example.com/qr?source=yohaku", "M"],
      ["HELLO WORLD", "L"],
      ["12345678901234567890", "Q"],
      ["Yohaku 余白", "H"],
    ] as const

    for (const [text, errorCorrectionLevel] of cases) {
      const png = await qrcode.toBuffer(text, {
        type: "png",
        margin: 4,
        width: 512,
        errorCorrectionLevel,
      })
      const image = await decodePng(new Uint8Array(png))

      await expect(scanQrPixels(image.data, image.width, image.height)).resolves.toBe(text)
    }
  })

  it("reads rotated and inverted QR images", async () => {
    const text = "https://example.com/rotated?source=yohaku"
    const png = await qrcode.toBuffer(text, { type: "png", margin: 4, width: 384 })
    const image = await decodePng(new Uint8Array(png))

    for (const degrees of [15, 30, 45, 90, 180, 270]) {
      const rotated = rotate(image, degrees)

      await expect(scanQrPixels(rotated.data, rotated.width, rotated.height)).resolves.toBe(text)
    }

    const inverted = invert(image)

    await expect(scanQrPixels(inverted.data, inverted.width, inverted.height)).resolves.toBe(text)
  })

  it.each([0, 15, 45, 90])("reads a large QR rotated by %i degrees", async (degrees) => {
    const text = "z".repeat(1000)
    const png = await qrcode.toBuffer(text, { type: "png", margin: 4, width: 512 })
    const image = await decodePng(new Uint8Array(png))
    const rotated = degrees === 0 ? image : rotate(image, degrees)

    await expect(scanQrPixels(rotated.data, rotated.width, rotated.height)).resolves.toBe(text)
  })

  it("reads a perspective-warped QR image", async () => {
    const text = "https://example.com/perspective?source=yohaku"
    const png = await qrcode.toBuffer(text, { type: "png", margin: 4, width: 384 })
    const image = await decodePng(new Uint8Array(png))
    const warped = warpPerspective(image, 480, 480)

    await expect(scanQrPixels(warped.data, warped.width, warped.height)).resolves.toBe(text)
  })
})
