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
import { strToU8, zipSync } from "fflate"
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

  it("paginates OOXML defaults like the previous engine", async () => {
    const children = Array.from(
      { length: 120 },
      (_, index) =>
        new Paragraph(
          `Paragraph ${index + 1}: The quick brown fox jumps over the lazy dog. This is a representative line of body text used to compare pagination between renderers.`,
        ),
    )
    const pdf = convert_docx_to_pdf(
      new Uint8Array(await Packer.toBuffer(new Document({ sections: [{ children }] }))),
    )
    const loaded = await PDFDocument.load(pdf)

    expect(loaded.getPageCount()).toBe(4)
  })

  it("collapses paragraph spacing between consecutive paragraphs", async () => {
    const children = Array.from(
      { length: 40 },
      (_, index) =>
        new Paragraph({
          text: `Para ${index} body`,
          spacing: { before: 100, after: 200 },
        }),
    )
    const pdf = convert_docx_to_pdf(
      new Uint8Array(await Packer.toBuffer(new Document({ sections: [{ children }] }))),
    )
    const pages = await extractPdfText(pdf)

    expect(pages).toHaveLength(2)
    expect(pages[0]).toContain("Para 31 body")
    expect(pages[1]).toContain("Para 32 body")
  })

  it("deobfuscates and embeds document fonts", () => {
    const ttf = makeSyntheticTtf()
    const key = [255, 238, 221, 204, 187, 170, 153, 136, 102, 119, 68, 85, 0, 17, 34, 51]
    const odttf = ttf.slice()

    for (let index = 0; index < 32; index += 1) {
      odttf[index] = (odttf[index] ?? 0) ^ (key[index % 16] ?? 0)
    }

    const docx = zipSync({
      "word/document.xml": strToU8(
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:rPr><w:rFonts w:ascii="YohakuFace" w:hAnsi="YohakuFace"/></w:rPr><w:t>Embedded face text</w:t></w:r></w:p></w:body></w:document>',
      ),
      "word/fontTable.xml": strToU8(
        '<?xml version="1.0"?><w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:font w:name="YohakuFace"><w:embedRegular r:id="rIdFont" w:fontKey="{00112233-4455-6677-8899-AABBCCDDEEFF}"/></w:font></w:fonts>',
      ),
      "word/_rels/fontTable.xml.rels": strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdFont" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/font1.odttf"/></Relationships>',
      ),
      "word/fonts/font1.odttf": odttf,
    })
    const pdf = convert_docx_to_pdf(docx)
    const raw = new TextDecoder("latin1").decode(pdf)

    expect(raw).toContain("/BaseFont /YohakuFace")
    expect(raw).toContain("/FontFile2")
    expect(raw).toContain("/Widths [")
  })
})

const makeSyntheticTtf = () => {
  const bytes = new Uint8Array(400)
  const view = new DataView(bytes.buffer)
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      bytes[offset + index] = text.charCodeAt(index)
    }
  }

  view.setUint32(0, 0x00010000)
  view.setUint16(4, 5)

  const record = (slot: number, tag: string, offset: number, length: number) => {
    const base = 12 + slot * 16

    ascii(base, tag)
    view.setUint32(base + 4, 0)
    view.setUint32(base + 8, offset)
    view.setUint32(base + 12, length)
  }

  record(0, "head", 96, 54)
  record(1, "hhea", 152, 36)
  record(2, "maxp", 192, 32)
  record(3, "hmtx", 224, 8)
  record(4, "cmap", 240, 60)
  view.setUint16(96 + 18, 1000)
  view.setInt16(152 + 4, 800)
  view.setInt16(152 + 6, -200)
  view.setUint16(152 + 34, 1)
  view.setUint32(192, 0x00005000)
  view.setUint16(192 + 4, 2)
  view.setUint16(224, 500)
  view.setInt16(224 + 2, 0)
  view.setUint16(240, 0)
  view.setUint16(242, 1)
  view.setUint16(244, 3)
  view.setUint16(246, 1)
  view.setUint32(248, 12)
  view.setUint16(252, 4)
  view.setUint16(254, 24)
  view.setUint16(256, 0)
  view.setUint16(258, 2)
  view.setUint16(262, 0x7e)
  view.setUint16(264, 0)
  view.setUint16(266, 0x20)
  view.setUint16(268, 0xffe1)
  view.setUint16(270, 0)

  return bytes
}
