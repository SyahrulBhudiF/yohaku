import { unzipSync } from "fflate"
import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { extractPdfPages, mergePdfPages, splitPdf } from "@/features/pdf-tools/process"
import type { PdfFileEntry } from "@/features/pdf-tools/store"
import { MAX_SPLIT_OUTPUTS } from "@/libs/schemas/pdf"
import { extractPdfText, fixtureFile } from "../../support/pdf"

const fixture = async (
  name: string,
  pageCount: number,
  password?: string,
): Promise<PdfFileEntry> => {
  const file = await fixtureFile(name)

  return {
    id: name,
    file,
    name,
    size: file.size,
    pageCount,
    ...(password === undefined ? {} : { password }),
  }
}

describe("PDF page processes", () => {
  it("merges interleaved file selections into a named PDF and forwards the source password", async () => {
    const a = await fixture("a.pdf", 3)
    const encrypted = await fixture("enc.pdf", 2, "secret")
    const output = await mergePdfPages({
      files: [a, encrypted],
      pages: [
        { id: "enc:2", fileId: encrypted.id, pageNumber: 2 },
        { id: "a:3", fileId: a.id, pageNumber: 3 },
        { id: "enc:1", fileId: encrypted.id, pageNumber: 1 },
      ],
    })

    expect(output).toMatchObject({
      fileName: "merged.pdf",
      bytes: output.blob.size,
      inputBytes: a.size + encrypted.size,
      pages: 3,
    })
    expect(output.blob.type).toBe("application/pdf")
    expect(await extractPdfText(output.blob)).toEqual(["enc page 2", "a page 3", "enc page 1"])
  })

  it("rejects a merge selection whose source file is missing", async () => {
    await expect(
      mergePdfPages({ files: [], pages: [{ id: "missing:1", fileId: "missing", pageNumber: 1 }] }),
    ).rejects.toMatchObject({ _tag: "PdfProcessingError", message: "A selected PDF is missing." })
  })

  it("returns a one-range split as a PDF instead of a ZIP", async () => {
    const file = await fixture("a.pdf", 3)
    const output = await splitPdf({
      file,
      mode: "ranges",
      pagesPerFile: 1,
      ranges: [{ start: 2, end: 3 }],
    })

    expect(output).toMatchObject({
      fileName: "pages-2-3.pdf",
      bytes: output.blob.size,
      inputBytes: file.size,
      pages: 3,
      outputs: 1,
    })
    expect(output.blob.type).toBe("application/pdf")
    expect(await extractPdfText(output.blob)).toEqual(["a page 2", "a page 3"])
  })

  it("packages every-page split outputs into a ZIP with one readable PDF per page", async () => {
    const file = await fixture("a.pdf", 3)
    const output = await splitPdf({ file, mode: "every", pagesPerFile: 2, ranges: [] })
    const entries = unzipSync(new Uint8Array(await output.blob.arrayBuffer()))

    expect(output).toMatchObject({
      fileName: "a-split.zip",
      bytes: output.blob.size,
      inputBytes: file.size,
      pages: 3,
      outputs: 3,
    })
    expect(output.blob.type).toBe("application/zip")
    expect(Object.keys(entries)).toEqual(["page-1.pdf", "page-2.pdf", "page-3.pdf"])
    expect(await Promise.all(Object.values(entries).map((bytes) => extractPdfText(bytes)))).toEqual(
      [["a page 1"], ["a page 2"], ["a page 3"]],
    )
  })

  it("rejects a split that exceeds the output-file limit", async () => {
    const pdf = await PDFDocument.create()
    const pageCount = MAX_SPLIT_OUTPUTS + 1

    for (let page = 0; page < pageCount; page++) {
      pdf.addPage([72, 72])
    }

    const file = new File([new Uint8Array(await pdf.save())], "many.pdf", {
      type: "application/pdf",
    })

    await expect(
      splitPdf({
        file: { id: "many", file, name: file.name, size: file.size, pageCount },
        mode: "every",
        pagesPerFile: 1,
        ranges: [],
      }),
    ).rejects.toMatchObject({
      _tag: "PdfProcessingError",
      message: `A split can create at most ${MAX_SPLIT_OUTPUTS} files.`,
    })
  })

  it("extracts only the chosen page from an encrypted PDF into a named download", async () => {
    const file = await fixture("enc.pdf", 2, "secret")
    const output = await extractPdfPages({ file, pages: [2] })

    expect(output).toMatchObject({
      fileName: "enc-pages.pdf",
      bytes: output.blob.size,
      inputBytes: file.size,
      pages: 1,
      outputs: 1,
    })
    expect(output.blob.type).toBe("application/pdf")
    expect(await extractPdfText(output.blob, "secret")).toEqual(["enc page 2"])
  })
})
