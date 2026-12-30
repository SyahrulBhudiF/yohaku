import { unzipSync, zlibSync } from "fflate"
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  StandardFonts,
} from "pdf-lib"
import { beforeAll, describe, expect, it } from "vitest"

import { compressPdfBatch, compressPdfFile } from "@/features/pdf-compress/process"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { initImageCodecs } from "../../support/image-codecs"
import { initPdfImage } from "../../support/pdf-image"
import { extractPdfText, fixtureFile } from "../../support/pdf"

beforeAll(async () => {
  initPdfImage()
  await initImageCodecs()
}, 60_000)

const noisyImage = (width: number, height: number) => {
  const data = new Uint8ClampedArray(width * height * 4)
  let seed = 0x12345678

  for (let index = 0; index < width * height; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0

    const offset = index * 4

    data[offset] = seed >>> 24
    data[offset + 1] = (seed >>> 16) & 0xff
    data[offset + 2] = (seed >>> 8) & 0xff
    data[offset + 3] = 255
  }

  return new ImageData(data, width, height)
}

const jpegPdfFile = async () => {
  const encode = (await import("@jsquash/jpeg/encode")).default
  const jpeg = new Uint8Array(
    await encode(noisyImage(640, 480), { quality: 92, progressive: false }),
  )
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([640, 480])
  const image = await pdf.embedJpg(jpeg)
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  page.drawImage(image, { x: 0, y: 0, width: 640, height: 480 })
  page.drawText("image page", { x: 24, y: 24, size: 12, font })

  return new File([new Uint8Array(await pdf.save())], "image.pdf", { type: "application/pdf" })
}

const flatePdfFile = async () => {
  const encode = (await import("@jsquash/png/encode")).default
  const png = new Uint8Array(await encode(noisyImage(320, 240)))
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([320, 240])
  const image = await pdf.embedPng(png)
  const font = await pdf.embedFont(StandardFonts.Helvetica)

  page.drawImage(image, { x: 0, y: 0, width: 320, height: 240 })
  page.drawText("flate page", { x: 24, y: 24, size: 12, font })

  return new File([new Uint8Array(await pdf.save())], "flate.pdf", { type: "application/pdf" })
}

const predictorPdfFile = async () => {
  const width = 320
  const height = 240
  const source = noisyImage(width, height)
  const rowBytes = width * 3
  const rgb = new Uint8Array(rowBytes * height)

  for (let index = 0, offset = 0; index < width * height; index++, offset += 3) {
    const pixel = index * 4

    rgb[offset] = source.data[pixel]!
    rgb[offset + 1] = source.data[pixel + 1]!
    rgb[offset + 2] = source.data[pixel + 2]!
  }

  const predicted = new Uint8Array((rowBytes + 1) * height)

  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1)

    predicted[row] = 2

    for (let x = 0; x < rowBytes; x++) {
      const up = y > 0 ? rgb[(y - 1) * rowBytes + x]! : 0

      predicted[row + 1 + x] = (rgb[y * rowBytes + x]! - up) & 0xff
    }
  }

  const encode = (await import("@jsquash/png/encode")).default
  const png = new Uint8Array(await encode(source))
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([width, height])
  const image = await pdf.embedPng(png)

  page.drawImage(image, { x: 0, y: 0, width, height })

  const compressed = zlibSync(predicted)

  for (const [ref, object] of pdf.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue

    const subtype = object.dict.lookup(PDFName.of("Subtype"))
    const color = object.dict.lookup(PDFName.of("ColorSpace"))

    if (
      subtype instanceof PDFName &&
      subtype.decodeText() === "Image" &&
      color instanceof PDFName &&
      color.decodeText() === "DeviceRGB"
    ) {
      object.dict.set(
        PDFName.of("DecodeParms"),
        pdf.context.obj({ Predictor: 12, Colors: 3, Columns: width, BitsPerComponent: 8 }),
      )
      pdf.context.assign(ref, PDFRawStream.of(object.dict, compressed))
    }
  }

  return {
    file: new File([new Uint8Array(await pdf.save())], "predictor.pdf", {
      type: "application/pdf",
    }),
    source,
  }
}

const blockAverages = (image: ImageData, blocks = 4) => {
  const averages: Array<number> = []
  const blockWidth = Math.floor(image.width / blocks)
  const blockHeight = Math.floor(image.height / blocks)

  for (let blockY = 0; blockY < blocks; blockY++) {
    for (let blockX = 0; blockX < blocks; blockX++) {
      let red = 0
      let green = 0
      let blue = 0
      let count = 0

      for (let y = blockY * blockHeight; y < (blockY + 1) * blockHeight; y++) {
        for (let x = blockX * blockWidth; x < (blockX + 1) * blockWidth; x++) {
          const offset = (y * image.width + x) * 4

          red += image.data[offset]!
          green += image.data[offset + 1]!
          blue += image.data[offset + 2]!
          count += 1
        }
      }

      averages.push(red / count, green / count, blue / count)
    }
  }

  return averages
}

const imageStreams = async (bytes: Uint8Array) => {
  const document = await PDFDocument.load(bytes, { updateMetadata: false })
  const streams: Array<{
    readonly filter: string | null
    readonly width: number | null
    readonly height: number | null
    readonly colorSpace: string | null
  }> = []

  for (const [, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue

    const subtype = object.dict.lookup(PDFName.of("Subtype"))

    if (!(subtype instanceof PDFName) || subtype.decodeText() !== "Image") continue

    const filter = object.dict.lookup(PDFName.of("Filter"))
    const width = object.dict.lookup(PDFName.of("Width"))
    const height = object.dict.lookup(PDFName.of("Height"))
    const colorSpace = object.dict.lookup(PDFName.of("ColorSpace"))

    streams.push({
      filter: filter instanceof PDFName ? filter.decodeText() : null,
      width: width instanceof PDFNumber ? width.asNumber() : null,
      height: height instanceof PDFNumber ? height.asNumber() : null,
      colorSpace: colorSpace instanceof PDFName ? colorSpace.decodeText() : null,
    })
  }

  return streams
}

describe("compressPdfFile", () => {
  it("losslessly optimizes a PDF and reports the byte sizes", async () => {
    const file = await fixtureFile("a.pdf")
    const result = await compressPdfFile({ file, quality: 100 })

    expect(result.fileName).toBe("a-compressed.pdf")
    expect(result.inputBytes).toBe(file.size)
    expect(result.outputBytes).toBe(result.blob.size)
    expect(result.pages).toBe(3)
    expect(result.recompressedImages).toBe(0)
    expect(result.encrypted).toBe(false)
    expect(result.blob.type).toBe("application/pdf")
    expect(await extractPdfText(new Uint8Array(await result.blob.arrayBuffer()))).toEqual([
      "a page 1",
      "a page 2",
      "a page 3",
    ])
  })

  it("recompresses embedded JPEGs more as quality drops while keeping text", async () => {
    const file = await jpegPdfFile()
    const high = await compressPdfFile({ file, quality: 80 })
    const low = await compressPdfFile({ file, quality: 30 })

    expect(low.outputBytes).toBeLessThan(high.outputBytes)
    expect(high.outputBytes).toBeLessThan(file.size)
    expect(await extractPdfText(new Uint8Array(await low.blob.arrayBuffer()))).toEqual([
      "image page",
    ])
    expect(await imageStreams(new Uint8Array(await low.blob.arrayBuffer()))).toEqual([
      { filter: "DCTDecode", width: 640, height: 480, colorSpace: "DeviceRGB" },
    ])
  })

  it("recompresses ASCII-wrapped grayscale JPEGs without adding color channels", async () => {
    const encode = (await import("@jsquash/jpeg/encode")).default
    const jpeg = await encode(noisyImage(320, 240), { quality: 95, color_space: 1 })
    const pdf = await PDFDocument.create()
    const image = await pdf.embedJpg(jpeg)

    pdf.addPage([320, 240]).drawImage(image)
    await pdf.flush()

    const stream = pdf.context.lookup(image.ref, PDFStream)
    const hex = new TextEncoder().encode(`${Buffer.from(jpeg).toString("hex")}>`)

    stream.dict.set(PDFName.of("Filter"), pdf.context.obj(["ASCIIHexDecode", "DCTDecode"]))
    pdf.context.assign(image.ref, PDFRawStream.of(stream.dict, hex))

    const file = new File([new Uint8Array(await pdf.save())], "scan.pdf", {
      type: "application/pdf",
    })
    const high = await compressPdfFile({ file, quality: 80 })
    const low = await compressPdfFile({ file, quality: 21 })

    expect(low.outputBytes).toBeLessThan(high.outputBytes)
    expect(high.recompressedImages).toBe(1)
    expect(low.recompressedImages).toBe(1)
    expect(await imageStreams(new Uint8Array(await low.blob.arrayBuffer()))).toEqual([
      { filter: "DCTDecode", width: 320, height: 240, colorSpace: "DeviceGray" },
    ])
  })

  it("recompresses Indexed palette Flate images and preserves colors", async () => {
    const width = 320
    const height = 240
    const palette = new Uint8Array(256 * 3)

    for (let index = 0; index < 256; index++) {
      palette[index * 3] = (index * 37) & 0xff
      palette[index * 3 + 1] = (index * 73) & 0xff
      palette[index * 3 + 2] = (index * 151) & 0xff
    }

    const indices = new Uint8Array(width * height)
    const expectedRgba = new Uint8ClampedArray(width * height * 4)
    let seed = 0x51a7f231

    for (let index = 0; index < width * height; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0

      const entry = seed >>> 24

      indices[index] = entry
      expectedRgba[index * 4] = palette[entry * 3]!
      expectedRgba[index * 4 + 1] = palette[entry * 3 + 1]!
      expectedRgba[index * 4 + 2] = palette[entry * 3 + 2]!
      expectedRgba[index * 4 + 3] = 255
    }

    const pdf = await PDFDocument.create()
    const page = pdf.addPage([width, height])
    const compressed = zlibSync(indices)
    const imageDict = pdf.context.obj({
      Type: "XObject",
      Subtype: "Image",
      Width: width,
      Height: height,
      BitsPerComponent: 8,
      ColorSpace: [
        PDFName.of("Indexed"),
        PDFName.of("DeviceRGB"),
        PDFNumber.of(255),
        PDFHexString.of(Buffer.from(palette).toString("hex")),
      ],
      Filter: "FlateDecode",
    })
    const imageRef = pdf.context.register(PDFRawStream.of(imageDict, compressed))

    page.node.set(PDFName.of("Resources"), pdf.context.obj({ XObject: { Im0: imageRef } }))
    const file = new File([new Uint8Array(await pdf.save())], "indexed.pdf", {
      type: "application/pdf",
    })
    const result = await compressPdfFile({ file, quality: 65 })
    const bytes = new Uint8Array(await result.blob.arrayBuffer())

    expect(result.recompressedImages).toBe(1)
    expect(result.outputBytes).toBeLessThan(file.size)
    expect(await imageStreams(bytes)).toEqual([
      { filter: "DCTDecode", width, height, colorSpace: "DeviceRGB" },
    ])

    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    let jpeg: Uint8Array | null = null

    for (const [, object] of document.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFRawStream)) continue

      const subtype = object.dict.lookup(PDFName.of("Subtype"))

      if (subtype instanceof PDFName && subtype.decodeText() === "Image") {
        jpeg = object.contents
      }
    }

    expect(jpeg).not.toBeNull()

    const decode = (await import("@jsquash/jpeg/decode")).default
    const decoded = await decode(jpeg!.slice().buffer)
    const expected = blockAverages(new ImageData(expectedRgba, width, height))
    const actual = blockAverages(decoded)

    for (let index = 0; index < expected.length; index++) {
      expect(Math.abs(actual[index]! - expected[index]!)).toBeLessThan(30)
    }
  })

  it("recompresses Flate-wrapped JPEGs and deduplicates repeated image streams", async () => {
    const encode = (await import("@jsquash/jpeg/encode")).default
    const jpeg = new Uint8Array(
      await encode(noisyImage(320, 240), { quality: 95, progressive: false }),
    )
    const pdf = await PDFDocument.create()
    const first = await pdf.embedJpg(jpeg)
    const second = await pdf.embedJpg(jpeg)

    pdf.addPage([320, 240]).drawImage(first)
    pdf.addPage([320, 240]).drawImage(second)
    await pdf.flush()

    const firstStream = pdf.context.lookup(first.ref, PDFStream)

    firstStream.dict.set(PDFName.of("Filter"), pdf.context.obj(["FlateDecode", "DCTDecode"]))
    pdf.context.assign(first.ref, PDFRawStream.of(firstStream.dict, zlibSync(jpeg)))

    const file = new File([new Uint8Array(await pdf.save())], "wrapped-dup.pdf", {
      type: "application/pdf",
    })
    const result = await compressPdfFile({ file, quality: 50 })
    const bytes = new Uint8Array(await result.blob.arrayBuffer())

    expect(result.recompressedImages).toBe(2)
    expect(result.outputBytes).toBeLessThan(file.size)
    expect(await imageStreams(bytes)).toEqual([
      { filter: "DCTDecode", width: 320, height: 240, colorSpace: "DeviceRGB" },
      { filter: "DCTDecode", width: 320, height: 240, colorSpace: "DeviceRGB" },
    ])
  })

  it("turns Flate images into JPEGs below 100 and leaves them alone at 100", async () => {
    const file = await flatePdfFile()
    const lossless = await compressPdfFile({ file, quality: 100 })
    const compressed = await compressPdfFile({ file, quality: 60 })
    const losslessStreams = await imageStreams(new Uint8Array(await lossless.blob.arrayBuffer()))
    const compressedStreams = await imageStreams(
      new Uint8Array(await compressed.blob.arrayBuffer()),
    )

    expect(losslessStreams.map((stream) => stream.filter)).not.toContain("DCTDecode")
    expect(compressedStreams).toContainEqual({
      filter: "DCTDecode",
      width: 320,
      height: 240,
      colorSpace: "DeviceRGB",
    })
    expect(compressed.outputBytes).toBeLessThan(file.size)
    expect(await extractPdfText(new Uint8Array(await compressed.blob.arrayBuffer()))).toEqual([
      "flate page",
    ])
  })

  it("decodes Flate images with PNG predictors into a matching JPEG", async () => {
    const { file, source } = await predictorPdfFile()
    const result = await compressPdfFile({ file, quality: 60 })
    const bytes = new Uint8Array(await result.blob.arrayBuffer())
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    let jpeg: Uint8Array | null = null

    expect(await imageStreams(bytes)).toContainEqual({
      filter: "DCTDecode",
      width: 320,
      height: 240,
      colorSpace: "DeviceRGB",
    })

    for (const [, object] of document.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFRawStream)) continue

      const subtype = object.dict.lookup(PDFName.of("Subtype"))
      const filter = object.dict.lookup(PDFName.of("Filter"))

      if (
        subtype instanceof PDFName &&
        subtype.decodeText() === "Image" &&
        filter instanceof PDFName &&
        filter.decodeText() === "DCTDecode"
      ) {
        jpeg = object.contents
      }
    }

    expect(jpeg).not.toBeNull()

    const decode = (await import("@jsquash/jpeg/decode")).default
    const decoded = await decode(jpeg!.slice().buffer)
    const expected = blockAverages(source)
    const actual = blockAverages(decoded)

    for (let index = 0; index < expected.length; index++) {
      expect(Math.abs(actual[index]! - expected[index]!)).toBeLessThan(30)
    }
  })

  it("maps an incorrect password to a tagged password error", async () => {
    const file = await fixtureFile("enc.pdf")

    await expect(compressPdfFile({ file, password: "wrong", quality: 80 })).rejects.toHaveProperty(
      "name",
      "PdfPasswordError",
    )
  })

  it("keeps an encrypted PDF protected on the lossless path", async () => {
    const file = await fixtureFile("enc.pdf")
    const result = await compressPdfFile({ file, password: "secret", quality: 80 })

    expect(result.outputBytes).toBeLessThanOrEqual(file.size)
    expect(result.recompressedImages).toBe(0)
    expect(result.encrypted).toBe(true)
    expect(await extractPdfText(result.blob, "secret")).toEqual(["enc page 1", "enc page 2"])
    await expect(extractPdfText(result.blob)).rejects.toBeDefined()
  })

  it("rejects non-PDF input before starting qpdf", async () => {
    const file = new File(["hello"], "hello.txt", { type: "text/plain" })

    await expect(compressPdfFile({ file, quality: 80 })).rejects.toMatchObject({
      _tag: "PdfInvalidFileError",
      message: "Choose a PDF file.",
    })
  })

  it("rejects PDFs above the reduced browser size limit before starting qpdf", async () => {
    const file = new File(["%PDF-"], "large.pdf", { type: "application/pdf" })

    Object.defineProperty(file, "size", { value: MAX_PDF_BYTES + 1 })

    expect(MAX_PDF_BYTES).toBe(100 * 1024 * 1024)
    await expect(compressPdfFile({ file, quality: 80 })).rejects.toMatchObject({
      _tag: "PdfCompressionError",
      message: `PDFs can be at most ${MAX_PDF_BYTES / 1024 / 1024} MB.`,
    })
  })
})

describe("compressPdfBatch", () => {
  it("keeps readable PDFs with colliding names and reports a protected PDF", async () => {
    const [first, second, protectedPdf] = await Promise.all([
      fixtureFile("a.pdf"),
      fixtureFile("b.pdf"),
      fixtureFile("enc.pdf"),
    ])
    const result = await compressPdfBatch(
      [first, protectedPdf, new File([second], first.name, { type: "application/pdf" })],
      80,
    )
    const files = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

    expect(result.completed).toBe(2)
    expect(result.failures).toEqual([
      { index: 1, name: "enc.pdf", message: "Compress password-protected PDFs individually." },
    ])
    expect(Object.keys(files)).toEqual(["a-compressed.pdf", "a-compressed-2.pdf"])
    expect(await extractPdfText(files["a-compressed.pdf"]!)).toEqual([
      "a page 1",
      "a page 2",
      "a page 3",
    ])
    expect(await extractPdfText(files["a-compressed-2.pdf"]!)).toEqual(["b page 1", "b page 2"])
  })

  it("applies the chosen quality to every file in the batch", async () => {
    const file = await jpegPdfFile()
    const copy = new File([file], "image-copy.pdf", { type: "application/pdf" })
    const low = await compressPdfBatch([file, copy], 30)
    const high = await compressPdfBatch([file, copy], 90)
    const files = unzipSync(new Uint8Array(await low.blob.arrayBuffer()))

    expect(low.blob.size).toBeLessThan(high.blob.size)
    expect(files["image-compressed.pdf"]!.byteLength).toBeLessThan(file.size)
    expect(files["image-copy-compressed.pdf"]).toBeDefined()
  })

  it("does not offer an empty ZIP when none of the PDFs can be compressed", async () => {
    const protectedPdf = await fixtureFile("enc.pdf")
    const empty = new File([], "empty.pdf", { type: "application/pdf" })

    await expect(compressPdfBatch([protectedPdf, empty], 80)).rejects.toMatchObject({
      _tag: "FileBatchError",
      message:
        "enc.pdf: Compress password-protected PDFs individually.\nempty.pdf: This PDF is empty.",
      failures: [
        { index: 0, name: "enc.pdf", message: "Compress password-protected PDFs individually." },
        { index: 1, name: "empty.pdf", message: "This PDF is empty." },
      ],
    })
  })

  it("keeps the library failure as the error cause", async () => {
    const file = new File(["not a pdf"], "broken.pdf", { type: "application/pdf" })
    const error = await compressPdfFile({ file, quality: 80 }).then(
      () => null,
      (cause: { readonly _tag?: string; readonly cause?: unknown }) => cause,
    )

    expect(error?._tag).toBe("PdfCompressionError")
    expect(error?.cause).toBeDefined()
  })
})
