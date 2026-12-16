import { unzipSync } from "fflate"
import { describe, expect, it } from "vitest"

import { compressPdfBatch, compressPdfFile } from "@/features/pdf-compress/process"
import { MAX_PDF_BYTES } from "@/libs/schemas/pdf"
import { extractPdfText, fixtureFile } from "../../support/pdf"

describe("compressPdfFile", () => {
  it("losslessly optimizes a PDF and reports the byte sizes", async () => {
    const file = await fixtureFile("a.pdf")
    const result = await compressPdfFile({ file })

    expect(result.fileName).toBe("a-compressed.pdf")
    expect(result.inputBytes).toBe(file.size)
    expect(result.outputBytes).toBe(result.blob.size)
    expect(result.pages).toBe(3)
    expect(result.blob.type).toBe("application/pdf")
    expect(await extractPdfText(new Uint8Array(await result.blob.arrayBuffer()))).toEqual([
      "a page 1",
      "a page 2",
      "a page 3",
    ])
  })

  it("maps an incorrect password to a tagged password error", async () => {
    const file = await fixtureFile("enc.pdf")

    await expect(compressPdfFile({ file, password: "wrong" })).rejects.toHaveProperty(
      "name",
      "PdfPasswordError",
    )
  })

  it("rejects non-PDF input before starting qpdf", async () => {
    const file = new File(["hello"], "hello.txt", { type: "text/plain" })

    await expect(compressPdfFile({ file })).rejects.toMatchObject({
      _tag: "PdfInvalidFileError",
      message: "Choose a PDF file.",
    })
  })

  it("rejects PDFs above the reduced browser size limit before starting qpdf", async () => {
    const file = new File(["%PDF-"], "large.pdf", { type: "application/pdf" })

    Object.defineProperty(file, "size", { value: MAX_PDF_BYTES + 1 })

    expect(MAX_PDF_BYTES).toBe(30 * 1024 * 1024)
    await expect(compressPdfFile({ file })).rejects.toMatchObject({
      _tag: "PdfCompressionError",
      message: "PDFs can be at most 30 MB.",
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
    const result = await compressPdfBatch([
      first,
      protectedPdf,
      new File([second], first.name, { type: "application/pdf" }),
    ])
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

  it("does not offer an empty ZIP when none of the PDFs can be compressed", async () => {
    const protectedPdf = await fixtureFile("enc.pdf")
    const empty = new File([], "empty.pdf", { type: "application/pdf" })

    await expect(compressPdfBatch([protectedPdf, empty])).rejects.toMatchObject({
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
    const error = await compressPdfFile({ file }).then(
      () => null,
      (cause: { readonly _tag?: string; readonly cause?: unknown }) => cause,
    )

    expect(error?._tag).toBe("PdfCompressionError")
    expect(error?.cause).toBeDefined()
  })
})
