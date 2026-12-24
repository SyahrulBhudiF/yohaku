import { readFileSync } from "node:fs"

import {
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx"
import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { convert_docx_to_pdf, initSync } from "@/libs/wasm/word-pdf-core/word_pdf_core.js"
import { extractPdfText } from "../../support/pdf"

const wasmPath = new URL(
  "../../../src/libs/wasm/word-pdf-core/word_pdf_core_bg.wasm",
  import.meta.url,
)

initSync({ module: readFileSync(wasmPath) })

const makeDocx = async () => {
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph("Yohaku conversion verification"),
          new Paragraph("This text must remain searchable in the PDF."),
        ],
      },
    ],
  })

  return new Uint8Array(await Packer.toBuffer(document))
}

describe("word-pdf-core", () => {
  it("renders DOCX text into a readable PDF", async () => {
    const pdf = convert_docx_to_pdf(await makeDocx())
    const document = await PDFDocument.load(pdf)
    const text = (await extractPdfText(pdf)).join(" ")

    expect(pdf.subarray(0, 4)).toEqual(new Uint8Array([37, 80, 68, 70]))
    expect(document.getPageCount()).toBe(1)
    expect(text).toContain("Yohaku conversion verification")
    expect(text).toContain("searchable in the PDF")
  })

  it("returns a DOCX-specific error for invalid input", () => {
    expect(() => convert_docx_to_pdf(new Uint8Array([1, 2, 3]))).toThrow(/opening DOCX/)
  })

  it("renders headers, footers, tables, and page numbers", async () => {
    const document = new Document({
      sections: [
        {
          headers: { default: new Header({ children: [new Paragraph("Header text")] }) },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  children: [
                    new TextRun("Footer Page "),
                    new TextRun({ children: [PageNumber.CURRENT] }),
                    new TextRun(" of "),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES] }),
                  ],
                }),
              ],
            }),
          },
          children: [
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [
                    new TableCell({ children: [new Paragraph("A1")] }),
                    new TableCell({ children: [new Paragraph("B1")] }),
                  ],
                }),
              ],
            }),
            new Paragraph("First page"),
            new Paragraph({ text: "Second page", pageBreakBefore: true }),
          ],
        },
      ],
    })
    const pdf = convert_docx_to_pdf(new Uint8Array(await Packer.toBuffer(document)))
    const loaded = await PDFDocument.load(pdf)
    const text = (await extractPdfText(pdf)).join(" ")

    expect(loaded.getPageCount()).toBe(2)
    expect(text).toContain("Header text")
    expect(text).toContain("Footer")
    expect(text).toContain("A1")
    expect(text).toContain("B1")
    expect(text).toContain("Page 1 of 2")
    expect(text).toContain("Page 2 of 2")
  })

  it("embeds inline images", async () => {
    const image = readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url))
    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              children: [
                new ImageRun({
                  type: "png",
                  data: image,
                  transformation: { width: 100, height: 100 },
                }),
              ],
            }),
          ],
        },
      ],
    })
    const pdf = convert_docx_to_pdf(new Uint8Array(await Packer.toBuffer(document)))
    const loaded = await PDFDocument.load(pdf)

    expect(loaded.getPageCount()).toBe(1)
    expect(new TextDecoder("latin1").decode(pdf)).toContain("/Subtype /Image")
  })
})
