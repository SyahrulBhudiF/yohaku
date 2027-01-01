import { assert, describe, it } from "@effect/vitest"
import { unzipSync } from "fflate"
import { beforeAll } from "vitest"

import { processImagesToPdf, type ImagePdfRetained } from "@/features/image-tools/image-to-pdf"
import type { ImagePdfFileEntry } from "@/features/image-tools/store"
import { encodeJpeg } from "@/libs/utils/image-codec/encode"
import { build_pdf } from "@/libs/wasm/image-pdf-core/image_pdf_core.js"
import { initImageCodecs, makePng } from "../../support/image-codecs"
import { initImagePdf } from "../../support/image-pdf"

const indexOfBytes = (haystack: Uint8Array, needle: Uint8Array) => {
  if (needle.length === 0 || needle.length > haystack.length) return -1

  for (let start = 0; start <= haystack.length - needle.length; start++) {
    let match = true

    for (let offset = 0; offset < needle.length; offset++) {
      if (haystack[start + offset] !== needle[offset]) {
        match = false
        break
      }
    }

    if (match) return start
  }

  return -1
}

beforeAll(async () => {
  await initImageCodecs()
  initImagePdf()
}, 60_000)

const makeEntry = async (name: string, width = 120, height = 80): Promise<ImagePdfFileEntry> => {
  const data = await makePng(width, height)
  const file = new File([data], name, { type: "image/png" })

  return { id: name, file, name, size: file.size, previewUrl: "" }
}

const loadPdf = async (data: Uint8Array) => {
  const { PDFDocument } = await import("pdf-lib")

  return PDFDocument.load(data)
}

describe("processImagesToPdf", () => {
  it("combines images into one PDF in order", async () => {
    const landscape = await makeEntry("landscape.png", 120, 80)
    const portrait = await makeEntry("portrait.png", 80, 120)
    const output = await processImagesToPdf({
      files: [landscape, portrait],
      mode: "one",
      pageSize: "fit",
      quality: 90,
    })
    const document = await loadPdf(new Uint8Array(await output.blob.arrayBuffer()))

    assert.strictEqual(output.blob.type, "application/pdf")
    assert.strictEqual(output.pdfs, 1)
    assert.strictEqual(document.getPageCount(), 2)
    assert.closeTo(document.getPage(0).getWidth(), 842, 0.5)
    assert.closeTo(document.getPage(1).getHeight(), 842, 0.5)
  })

  it("makes one PDF per image and zips them", async () => {
    const first = await makeEntry("same.png")
    const second = await makeEntry("same.png")
    const output = await processImagesToPdf({
      files: [first, second],
      mode: "separate",
      pageSize: "fit",
      quality: 90,
    })
    const zip = unzipSync(new Uint8Array(await output.blob.arrayBuffer()))

    assert.strictEqual(output.blob.type, "application/zip")
    assert.strictEqual(output.pdfs, 2)
    assert.deepEqual(Object.keys(zip).sort(), ["same-2.pdf", "same.pdf"])

    for (const data of Object.values(zip)) {
      const document = await loadPdf(data)

      assert.strictEqual(document.getPageCount(), 1)
    }
  })

  it("returns a single PDF without a ZIP for one image", async () => {
    const entry = await makeEntry("one.png")
    const output = await processImagesToPdf({
      files: [entry],
      mode: "separate",
      pageSize: "a4",
      quality: 90,
    })

    assert.strictEqual(output.blob.type, "application/pdf")
    assert.strictEqual(output.fileName, "one.pdf")
    assert.strictEqual(output.pdfs, 1)
  })

  it("embeds an upright JPEG", async () => {
    const encode = (await import("@jsquash/jpeg/encode")).default
    const pixels = new Uint8ClampedArray(80 * 60 * 4).fill(180)
    const jpeg = new Uint8Array(await encode(new ImageData(pixels, 80, 60), { quality: 90 }))
    const file = new File([jpeg], "photo.jpg", { type: "image/jpeg" })
    const output = await processImagesToPdf({
      files: [{ id: "photo", file, name: file.name, size: file.size, previewUrl: "" }],
      mode: "one",
      pageSize: "fit",
      quality: 90,
    })
    const pdf = new Uint8Array(await output.blob.arrayBuffer())
    const document = await loadPdf(pdf)

    assert.strictEqual(document.getPageCount(), 1)
    assert.isAtLeast(indexOfBytes(pdf, jpeg), 0)
  })

  it("re-encodes grayscale JPEGs instead of embedding them as DeviceRGB", async () => {
    const pixels = new Uint8ClampedArray(32 * 24 * 4)

    for (let index = 0; index < pixels.length; index += 4) {
      pixels[index] = 80
      pixels[index + 1] = 160
      pixels[index + 2] = 220
      pixels[index + 3] = 255
    }

    const jpeg = await encodeJpeg(new ImageData(pixels, 32, 24), 90, true)
    const file = new File([jpeg], "gray.jpg", { type: "image/jpeg" })
    const output = await processImagesToPdf({
      files: [{ id: "gray", file, name: file.name, size: file.size, previewUrl: "" }],
      mode: "one",
      pageSize: "fit",
      quality: 90,
    })
    const pdf = new Uint8Array(await output.blob.arrayBuffer())
    const document = await loadPdf(pdf)

    assert.strictEqual(document.getPageCount(), 1)
    assert.strictEqual(indexOfBytes(pdf, jpeg), -1)
    assert.isAtLeast(indexOfBytes(pdf, new TextEncoder().encode("/DCTDecode")), 0)
  })

  it("declares grayscale and Adobe CMYK JPEG colour spaces in the core", () => {
    // 16x12 frames: one luminance-only JPEG and one four-component JPEG from
    // ImageMagick, which writes the Adobe APP14 segment that marks CMYK as inverted.
    const gray = Uint8Array.from(
      Buffer.from(
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFgABAQEAAAAAAAAAAAAAAAAAAAcI/8QAGxAAAQQDAAAAAAAAAAAAAAAAAAUWF1RkorH/2gAIAQEAAD8AmkK4mohXE1N9NRFrcDURa3D/2Q==",
        "base64",
      ),
    )
    const cmyk = Uint8Array.from(
      Buffer.from(
        "/9j/7gAOQWRvYmUAZAAAAAAC/9sAQwAFAwQEBAMFBAQEBQUFBgcMCAcHBwcPCwsJDBEPEhIRDxERExYcFxMUGhURERghGBodHR8fHxMXIiQiHiQcHh8e/9sAQwEFBQUHBgcOCAgOHhQRFB4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4e/8AAFAgADAAQBAEiAAIRAQMRAQQiAP/EABYAAQEBAAAAAAAAAAAAAAAAAAACB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAVAQEBAAAAAAAAAAAAAAAAAAAHCP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAOBAEAAhEDEQQAAD8AoAoJsbmA/9k=",
        "base64",
      ),
    )

    const grayPdf = Buffer.from(build_pdf([{ data: gray, format: "jpeg" }], "fit")).toString(
      "latin1",
    )
    const cmykPdf = Buffer.from(build_pdf([{ data: cmyk, format: "jpeg" }], "fit")).toString(
      "latin1",
    )

    assert.include(grayPdf, "/ColorSpace /DeviceGray")
    assert.include(grayPdf, "/Filter /DCTDecode")
    assert.notInclude(grayPdf, "/Decode [")
    assert.include(cmykPdf, "/ColorSpace /DeviceCMYK")
    assert.include(cmykPdf, "/Decode [1 0 1 0 1 0 1 0]")
  })

  it("embeds a transparent PNG", async () => {
    const encode = (await import("@jsquash/png/encode")).default
    const pixels = new Uint8ClampedArray(40 * 30 * 4)

    for (let index = 0; index < 40 * 30; index++) {
      const offset = index * 4

      pixels[offset] = 200
      pixels[offset + 1] = 80
      pixels[offset + 2] = 40
      pixels[offset + 3] = index % 3 === 0 ? 0 : 180
    }

    const png = new Uint8Array(await encode(new ImageData(pixels, 40, 30)))
    const file = new File([png], "transparent.png", { type: "image/png" })
    const output = await processImagesToPdf({
      files: [{ id: "transparent", file, name: file.name, size: file.size, previewUrl: "" }],
      mode: "one",
      pageSize: "fit",
      quality: 90,
    })
    const document = await loadPdf(new Uint8Array(await output.blob.arrayBuffer()))

    assert.strictEqual(document.getPageCount(), 1)
  })

  it("rejects a file that is not an image", async () => {
    const file = new File([new TextEncoder().encode("not an image")], "bad.txt", {
      type: "text/plain",
    })

    const error = await processImagesToPdf({
      files: [{ id: "bad", file, name: file.name, size: file.size, previewUrl: "" }],
      mode: "one",
      pageSize: "fit",
      quality: 90,
    }).then(
      () => null,
      (cause: { readonly message?: string }) => cause,
    )

    assert.isNotNull(error)
    assert.isTrue((error.message ?? "").includes("not a readable image"))
  })

  it("keeps successful PDFs when one image fails and retries only that image", async () => {
    const good = await makeEntry("good.png")
    const flaky = await makeEntry("flaky.png")
    const read = flaky.file.arrayBuffer.bind(flaky.file)
    let reads = 0

    flaky.file.arrayBuffer = async () => {
      reads += 1

      if (reads === 1) throw new Error("Transient read failure")

      return read()
    }

    const retained: Array<ImagePdfRetained> = []
    const started: Array<string> = []
    const first = await processImagesToPdf(
      { files: [good, flaky], mode: "separate", pageSize: "fit", quality: 90 },
      {
        onStart: (id) => started.push(id),
        onPrepared: (entry) => retained.push(entry),
      },
    )

    assert.strictEqual(first.pdfs, 1)
    assert.deepEqual(
      first.failures.map(({ id }) => id),
      ["flaky.png"],
    )

    const startedBeforeRetry = started.length
    const second = await processImagesToPdf(
      { files: [good, flaky], mode: "separate", pageSize: "fit", quality: 90 },
      { retain: retained, onStart: (id) => started.push(id) },
    )
    const zip = unzipSync(new Uint8Array(await second.blob.arrayBuffer()))

    assert.deepEqual(Object.keys(zip).sort(), ["flaky.pdf", "good.pdf"])
    assert.deepEqual(second.failures, [])
    assert.strictEqual(second.pdfs, 2)
    assert.strictEqual(reads, 2)
    assert.deepEqual(started.slice(0, startedBeforeRetry).sort(), ["flaky.png", "good.png"])
    assert.deepEqual(started.slice(startedBeforeRetry), ["flaky.png"])
  })

  it("reports failed images in one-PDF mode and reuses prepared images on retry", async () => {
    const good = await makeEntry("good.png")
    const flaky = await makeEntry("flaky.png")
    const read = flaky.file.arrayBuffer.bind(flaky.file)
    let reads = 0

    flaky.file.arrayBuffer = async () => {
      reads += 1

      if (reads === 1) throw new Error("Transient read failure")

      return read()
    }

    const retained: Array<ImagePdfRetained> = []
    const error = await processImagesToPdf(
      { files: [good, flaky], mode: "one", pageSize: "fit", quality: 90 },
      { onPrepared: (entry) => retained.push(entry) },
    ).then(
      () => null,
      (cause: { readonly _tag?: string; readonly failures?: ReadonlyArray<{ id: string }> }) =>
        cause,
    )

    assert.strictEqual(error?._tag, "PdfProcessingError")
    assert.deepEqual(
      error?.failures?.map(({ id }) => id),
      ["flaky.png"],
    )

    const output = await processImagesToPdf(
      { files: [good, flaky], mode: "one", pageSize: "fit", quality: 90 },
      { retain: retained },
    )
    const document = await loadPdf(new Uint8Array(await output.blob.arrayBuffer()))

    assert.strictEqual(document.getPageCount(), 2)
    assert.strictEqual(reads, 2)
  })
})
