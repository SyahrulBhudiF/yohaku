import { beforeAll, describe, expect, it } from "vitest"
import * as bwip from "bwip-js/node"
import * as zxing from "@zxing/library"

import { generateBarcodeImage, scanBarcodePixels } from "@/libs/utils/barcode-wasm"
import { initBarcode } from "../../support/barcode"
import { initImageCodecs } from "../../support/image-codecs"

beforeAll(async () => {
  initBarcode()
  await initImageCodecs()
}, 60_000)

const decodePng = async (png: Uint8Array) => {
  const decode = (await import("@jsquash/png/decode")).default

  return decode(png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) as ArrayBuffer)
}

const zxingDecode = (image: ImageData) => {
  const pixels = new Int32Array(image.width * image.height)

  for (let index = 0, offset = 0; index < pixels.length; index++, offset += 4) {
    pixels[index] =
      ((image.data[offset] ?? 0) << 16) |
      ((image.data[offset + 1] ?? 0) << 8) |
      (image.data[offset + 2] ?? 0)
  }

  const hints = new Map<number, unknown>()

  hints.set(zxing.DecodeHintType.POSSIBLE_FORMATS, [
    zxing.BarcodeFormat.CODE_128,
    zxing.BarcodeFormat.EAN_13,
    zxing.BarcodeFormat.UPC_A,
  ])
  hints.set(zxing.DecodeHintType.TRY_HARDER, true)
  const reader = new zxing.MultiFormatReader()

  reader.setHints(hints)
  const result = reader.decode(
    new zxing.BinaryBitmap(
      new zxing.HybridBinarizer(new zxing.RGBLuminanceSource(pixels, image.width, image.height)),
    ),
  )
  const format = result.getBarcodeFormat()
  const label =
    format === zxing.BarcodeFormat.CODE_128
      ? "Code 128"
      : format === zxing.BarcodeFormat.EAN_13
        ? "EAN-13"
        : "UPC-A"

  return { format: label, text: result.getText() }
}

describe("barcode oracle compatibility", () => {
  it("Blood output scans with ZXing and bwip output scans with Blood", async () => {
    const cases = [
      ["code128", "Yohaku-128", "Code 128", "code128"],
      ["ean13", "4901234567894", "EAN-13", "ean13"],
      ["upca", "036000291452", "UPC-A", "upca"],
    ] as const

    for (const [format, text, label, bcid] of cases) {
      const bloodPng = await generateBarcodeImage(format, text, false)
      const bloodImage = await decodePng(bloodPng)

      expect(zxingDecode(bloodImage)).toEqual({ format: label, text })

      const bwipPng = await bwip.toBuffer({
        bcid,
        text,
        scale: 3,
        height: 14,
        padding: 8,
        includetext: true,
      })
      const bwipImage = await decodePng(new Uint8Array(bwipPng))

      await expect(
        scanBarcodePixels(bwipImage.data, bwipImage.width, bwipImage.height),
      ).resolves.toEqual({
        format: label,
        text,
      })
    }
  })
})
