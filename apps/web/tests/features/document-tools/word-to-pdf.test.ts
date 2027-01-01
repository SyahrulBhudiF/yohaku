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
import { strToU8, unzlibSync, zipSync } from "fflate"
import { PDFDocument } from "pdf-lib"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import { describe, expect, it } from "vitest"

import { convert_docx_to_pdf, initSync } from "@/libs/wasm/word-pdf-core/word_pdf_core.js"
import { extractPdfText } from "../../support/pdf"

const wasmPath = new URL(
  "../../../src/libs/wasm/word-pdf-core/word_pdf_core_bg.wasm",
  import.meta.url,
)

initSync({ module: readFileSync(wasmPath) })

const DOCX_NAMESPACES =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

const makeRawDocx = (body: string, extra: Record<string, Uint8Array> = {}) =>
  zipSync({
    "word/document.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
    ),
    ...extra,
  })

interface PdfTextItem {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly width: number
}

const pdfTextItems = async (bytes: Uint8Array) => {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true })
  const document = await task.promise
  const pages: Array<Array<PdfTextItem>> = []

  for (let number = 1; number <= document.numPages; number += 1) {
    const page = await document.getPage(number)
    const content = await page.getTextContent()

    pages.push(
      content.items
        .filter((item) => "str" in item)
        .map((item) => ({
          text: "str" in item ? item.str : "",
          x: "str" in item ? item.transform[4]! : 0,
          y: "str" in item ? item.transform[5]! : 0,
          width: "str" in item ? item.width : 0,
        })),
    )
  }

  await task.destroy()

  return pages
}

const pdfDecompressedStreams = (pdf: Uint8Array) => {
  const raw = new TextDecoder("latin1").decode(pdf)
  const streams: Array<string> = []
  let cursor = 0

  while ((cursor = raw.indexOf("stream\n", cursor)) >= 0) {
    cursor += 7
    const end = raw.indexOf("\nendstream", cursor)

    if (end < 0) break

    try {
      streams.push(new TextDecoder("latin1").decode(unzlibSync(pdf.slice(cursor, end))))
    } catch {
      // Embedded font streams are not page content.
    }

    cursor = end + 10
  }

  return streams
}

const findTextItem = (items: Array<PdfTextItem>, text: string) => {
  const item = items.find((candidate) => candidate.text.trim() === text)

  expect(item).toBeDefined()

  return item!
}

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

  it("justifies wrapped paragraphs and leaves the last line aligned left", async () => {
    const text =
      "This justified paragraph should wrap across multiple lines so the renderer stretches the spaces between words on every line except the final line while keeping the last line left aligned for normal Word behavior."
    const justified = makeRawDocx(
      `<w:p><w:pPr><w:jc w:val="both"/></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`,
    )
    const left = makeRawDocx(`<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`)
    const justifiedItems = (await pdfTextItems(convert_docx_to_pdf(justified)))[0]!
    const leftItems = (await pdfTextItems(convert_docx_to_pdf(left)))[0]!
    const justifiedFirst = justifiedItems.find((item) => item.text.startsWith("This justified"))
    const leftFirst = leftItems.find((item) => item.text.startsWith("This justified"))

    expect(justifiedFirst).toBeDefined()
    expect(leftFirst).toBeDefined()
    expect(justifiedFirst!.x + justifiedFirst!.width).toBeGreaterThan(
      leftFirst!.x + leftFirst!.width + 4,
    )
    expect(justifiedFirst!.x + justifiedFirst!.width).toBeGreaterThan(72 + 468 - 6)
    const justifiedLast = justifiedItems.find((item) => item.text.includes("normal Word"))

    expect(justifiedLast?.x).toBeCloseTo(72, 1)
  })

  it("applies left, center, and right tab stops and reads default tab spacing", async () => {
    const docx = makeRawDocx(
      `<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="2880"/><w:tab w:val="center" w:pos="5760"/><w:tab w:val="right" w:pos="8640"/></w:tabs></w:pPr><w:r><w:t>Left</w:t><w:tab/><w:t>Middle</w:t><w:tab/><w:t>Center</w:t><w:tab/><w:t>End</w:t></w:r></w:p>` +
        `<w:p><w:r><w:t>Before</w:t><w:tab/><w:t>After</w:t></w:r></w:p>`,
      {
        "word/settings.xml": strToU8(
          '<?xml version="1.0"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="1440"/></w:settings>',
        ),
      },
    )
    const items = (await pdfTextItems(convert_docx_to_pdf(docx)))[0]!
    const left = findTextItem(items, "Left")

    const middle = findTextItem(items, "Middle")
    const center = findTextItem(items, "Center")
    const end = findTextItem(items, "End")

    expect(left.x).toBeCloseTo(72, 1)
    expect(middle.x).toBeCloseTo(72 + 144, 1)
    expect(center.x + center.width / 2).toBeCloseTo(72 + 288, 0)
    expect(end.x + end.width).toBeCloseTo(72 + 432, 0)
    expect(findTextItem(items, "After").x).toBeCloseTo(72 + 72, 1)
  })

  it("draws a bar on each line without treating it as a text stop", async () => {
    const docx = makeRawDocx(
      `<w:p><w:pPr><w:tabs><w:tab w:val="bar" w:pos="1440"/><w:tab w:val="left" w:pos="2880"/></w:tabs></w:pPr>` +
        `<w:r><w:t>Left</w:t><w:tab/><w:t>Right</w:t><w:br/><w:t>Second</w:t></w:r></w:p>`,
    )
    const pdf = convert_docx_to_pdf(docx)
    const bars = [
      ...pdfDecompressedStreams(pdf)
        .join("\n")
        .matchAll(/144\.0 ([\d.]+) m\n144\.0 ([\d.]+) l\nS/g),
    ]

    expect(bars).toHaveLength(2)
    expect(Number(bars[0]![1])).toBeGreaterThan(Number(bars[0]![2]))
    expect(bars[0]![2]).toBe(bars[1]![1])
    expect(findTextItem((await pdfTextItems(pdf))[0]!, "Right").x).toBeCloseTo(216, 1)
  })

  it("renders vertical merges and images inside table cells", async () => {
    const image = readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url))
    const drawing =
      '<w:drawing><wp:inline><wp:extent cx="1270000" cy="1270000"/><wp:docPr id="1" name="pic"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="1270000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>'
    const docx = makeRawDocx(
      `<w:tbl><w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>` +
        `<w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Merged cell text</w:t></w:r></w:p><w:p><w:r>${drawing}</w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Row A</w:t></w:r></w:p></w:tc></w:tr>` +
        `<w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc><w:tc><w:p><w:r><w:t>Row B</w:t></w:r></w:p></w:tc></w:tr>` +
        `</w:tbl>`,
      {
        "word/_rels/document.xml.rels": strToU8(
          '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>',
        ),
        "word/media/image1.png": new Uint8Array(image),
      },
    )
    const pdf = convert_docx_to_pdf(docx)
    const raw = new TextDecoder("latin1").decode(pdf)
    const pages = await extractPdfText(pdf)
    const items = (await pdfTextItems(pdf))[0]!
    const merged = findTextItem(items, "Merged cell text")
    const rowA = findTextItem(items, "Row A")
    const rowB = findTextItem(items, "Row B")

    expect(raw).toContain("/Subtype /Image")
    expect(pages.join(" ").match(/Merged cell text/g)).toHaveLength(1)
    expect(merged.y).toBeCloseTo(rowA.y, 0)
    expect(rowA.y - rowB.y).toBeGreaterThan(30)
  })

  it("renders nested tables and tables in headers and footers", async () => {
    const table = (cells: string) =>
      `<w:tbl><w:tblGrid>${'<w:gridCol w:w="2880"/>'}${'<w:gridCol w:w="2880"/>'}</w:tblGrid>${cells}</w:tbl>`
    const row = (left: string, right: string) =>
      `<w:tr><w:tc><w:p><w:r><w:t>${left}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>${right}</w:t></w:r></w:p></w:tc></w:tr>`
    const header = `<?xml version="1.0"?><w:hdr ${DOCX_NAMESPACES}><w:tbl><w:tblGrid><w:gridCol w:w="5760"/><w:gridCol w:w="3240"/></w:tblGrid>${row("Header left", "Header right")}</w:tbl></w:hdr>`
    const footer = `<?xml version="1.0"?><w:ftr ${DOCX_NAMESPACES}>${table(row("Footer left", "Footer right"))}</w:ftr>`
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
          `<w:tbl><w:tblGrid><w:gridCol w:w="5760"/><w:gridCol w:w="2880"/></w:tblGrid>` +
          `<w:tr><w:tc><w:p><w:r><w:t>Outer cell</w:t></w:r></w:p>${table(row("Inner A", "Inner B"))}</w:tc>` +
          `<w:tc><w:p><w:r><w:t>Right cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` +
          `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/header1.xml": strToU8(header),
      "word/footer1.xml": strToU8(footer),
      "word/_rels/document.xml.rels": strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rIdHeader" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
          '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
          "</Relationships>",
      ),
    })
    const text = (await extractPdfText(convert_docx_to_pdf(docx))).join(" ")

    expect(text).toContain("Outer cell")
    expect(text).toContain("Inner A")
    expect(text).toContain("Inner B")
    expect(text).toContain("Right cell")
    expect(text).toContain("Header left")
    expect(text).toContain("Header right")
    expect(text).toContain("Footer left")
    expect(text).toContain("Footer right")
  })

  it("renders anchored images, drawing text boxes, and legacy VML shapes", async () => {
    const image = readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url))
    const floatingImage =
      '<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>6858000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>914400</wp:posOffset></wp:positionV><wp:extent cx="1270000" cy="1270000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="1" name="Floating"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="1270000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing>'
    const textBox =
      '<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="2" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>1524000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>127000</wp:posOffset></wp:positionV><wp:extent cx="3048000" cy="1143000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="2" name="TextBox"/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3048000" cy="1143000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></wps:spPr><wps:txbx><w:txbxContent><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Drawing text box title</w:t></w:r></w:p><w:p><w:r><w:t>Second line inside drawing box.</w:t></w:r></w:p></w:txbxContent></wps:txbx><wps:bodyPr/></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing>'
    const vmlPicture =
      '<w:pict><v:shape style="width:90pt;height:60pt"><v:imagedata r:id="rIdImg"/></v:shape></w:pict>'
    const vmlTextBox =
      '<w:pict><v:shape style="position:absolute;margin-left:340pt;margin-top:200pt;width:120pt;height:50pt"><v:textbox><w:txbxContent><w:p><w:r><w:t>VML text box content</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict>'
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES} xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><w:body>` +
          `<w:p><w:r><w:t>Body paragraph before anchors.</w:t></w:r><w:r>${floatingImage}</w:r><w:r>${textBox}</w:r><w:r>${vmlTextBox}</w:r></w:p>` +
          `<w:p><w:r><w:t>Legacy VML image:</w:t></w:r><w:r>${vmlPicture}</w:r></w:p>` +
          `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/_rels/document.xml.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>',
      ),
      "word/media/image1.png": new Uint8Array(image),
    })
    const pdf = convert_docx_to_pdf(docx)
    const text = (await extractPdfText(pdf)).join(" ")
    const items = (await pdfTextItems(pdf))[0]!

    expect(new TextDecoder("latin1").decode(pdf)).toContain("/Subtype /Image")
    expect(text).toContain("Drawing text box title")
    expect(text).toContain("Second line inside drawing box.")
    expect(text).toContain("VML text box content")
    expect(text).toContain("Legacy VML image:")
    expect(findTextItem(items, "Drawing text box title").x).toBeCloseTo(72 + 120, 1)
    expect(findTextItem(items, "VML text box content").x).toBeCloseTo(340, 1)
  })

  it("splits a footnote taller than the page area across pages", async () => {
    const noteParagraphs = Array.from(
      { length: 70 },
      (_, index) =>
        `<w:p><w:r><w:t>Footnote paragraph ${index + 1}. Short note line.</w:t></w:r></w:p>`,
    ).join("")
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
          `<w:p><w:r><w:t>Body with a huge footnote</w:t><w:footnoteReference w:id="1"/></w:r></w:p>` +
          `<w:p><w:r><w:t>After the reference paragraph.</w:t></w:r></w:p>` +
          `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/footnotes.xml": strToU8(
        `<?xml version="1.0"?><w:footnotes ${DOCX_NAMESPACES}>` +
          `<w:footnote w:id="0" w:type="separator"/>` +
          `<w:footnote w:id="1"><w:p><w:r><w:footnoteRef/></w:r></w:p>${noteParagraphs}</w:footnote>` +
          `</w:footnotes>`,
      ),
    })
    const pages = await pdfTextItems(convert_docx_to_pdf(docx))
    const text = pages
      .flat()
      .map((item) => item.text)
      .join(" ")
    const noteItems = (items: Array<PdfTextItem>) =>
      items.filter((item) => item.text.includes("Footnote paragraph"))

    expect(pages.length).toBeGreaterThanOrEqual(3)
    expect(text.match(/Footnote paragraph/g)).toHaveLength(70)
    expect(text).toContain("Footnote paragraph 1.")
    expect(text).toContain("Footnote paragraph 70.")
    expect(text).toContain("After the reference paragraph.")

    // The first page shows the body text above the lines of the footnote that fit.
    const firstPageBody = findTextItem(pages[0]!, "Body with a huge footnote1")
    const firstPageNotes = noteItems(pages[0]!)

    expect(firstPageNotes.length).toBeGreaterThan(0)
    expect(firstPageNotes.length).toBeLessThan(70)
    expect(Math.max(...firstPageNotes.map((item) => item.y))).toBeLessThan(firstPageBody.y)

    // Overflow continues on a following page without repeating body content.
    const overflowPage = pages.find(
      (page) =>
        noteItems(page).length > 0 &&
        !page.some((item) => item.text.includes("Body with a huge footnote")),
    )

    expect(overflowPage).toBeDefined()
    expect(noteItems(overflowPage!).length).toBeGreaterThan(0)
    expect(Math.max(...noteItems(overflowPage!).map((item) => item.y))).toBeGreaterThan(600)
    expect(
      pages.some((page) =>
        page.some((item) => item.text.includes("After the reference paragraph.")),
      ),
    ).toBe(true)
    expect(
      noteItems(pages[pages.length - 1]!).some((item) =>
        item.text.includes("Footnote paragraph 70."),
      ),
    ).toBe(true)
  })

  it("renders footnote and endnote text after the body", async () => {
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
          `<w:p><w:r><w:t>Body with a footnote</w:t><w:footnoteReference w:id="1"/><w:t> and an endnote</w:t><w:endnoteReference w:id="2"/></w:r></w:p>` +
          `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
      "word/footnotes.xml": strToU8(
        `<?xml version="1.0"?><w:footnotes ${DOCX_NAMESPACES}><w:footnote w:id="0" w:type="separator"/><w:footnote w:id="1"><w:p><w:r><w:footnoteRef/></w:r><w:r><w:t>Footnote body text</w:t></w:r></w:p></w:footnote></w:footnotes>`,
      ),
      "word/endnotes.xml": strToU8(
        `<?xml version="1.0"?><w:endnotes ${DOCX_NAMESPACES}><w:endnote w:id="0" w:type="separator"/><w:endnote w:id="2"><w:p><w:r><w:endnoteRef/></w:r><w:r><w:t>Endnote body text</w:t></w:r></w:p></w:endnote></w:endnotes>`,
      ),
    })
    const pdf = convert_docx_to_pdf(docx)
    const text = (await extractPdfText(pdf)).join(" ")
    const items = (await pdfTextItems(pdf))[0]!
    const bodyItem = items.find((item) => item.text.includes("Body with a footnote"))
    const footnoteItem = items.find((item) => item.text.includes("Footnote body text"))

    expect(text).toContain("Body with a footnote")
    expect(text).toContain("Footnote body text")
    expect(text).toContain("Endnote body text")
    expect(footnoteItem!.y).toBeLessThan(bodyItem!.y - 40)
  })

  it("continues continuous section breaks on the same page when setup matches", async () => {
    const setup =
      '<w:pgSz w:w="12240" w:h="15840"/>' +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>'
    const header = (text: string) =>
      `<?xml version="1.0"?><w:hdr ${DOCX_NAMESPACES}><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:hdr>`
    const makeSections = (secondHeader: boolean) =>
      zipSync({
        "word/document.xml": strToU8(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
            `<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rIdHeaderA"/>${setup}</w:sectPr></w:pPr><w:r><w:t>Section one text</w:t></w:r></w:p>` +
            `<w:p><w:r><w:t>Section two text</w:t></w:r></w:p>` +
            `<w:sectPr><w:type w:val="continuous"/>` +
            (secondHeader ? '<w:headerReference w:type="default" r:id="rIdHeaderB"/>' : "") +
            `${setup}</w:sectPr>` +
            `</w:body></w:document>`,
        ),
        "word/header1.xml": strToU8(header("Header A")),
        "word/header2.xml": strToU8(header("Header B")),
        "word/_rels/document.xml.rels": strToU8(
          '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
            '<Relationship Id="rIdHeaderA" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
            (secondHeader
              ? '<Relationship Id="rIdHeaderB" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>'
              : "") +
            "</Relationships>",
        ),
      })
    const continued = convert_docx_to_pdf(makeSections(false))
    const continuedPages = await pdfTextItems(continued)
    const continuedItems = continuedPages[0]!

    expect(continuedPages).toHaveLength(1)
    expect(findTextItem(continuedItems, "Section one text")).toBeDefined()
    expect(findTextItem(continuedItems, "Section two text")).toBeDefined()
    expect(findTextItem(continuedItems, "Section two text").y).toBeLessThan(
      findTextItem(continuedItems, "Section one text").y,
    )
    expect(continuedItems.filter((item) => item.text.trim() === "Header A")).toHaveLength(1)

    // A different running header cannot share the page, so the break starts a new one.
    const separated = convert_docx_to_pdf(makeSections(true))
    const separatedPages = await pdfTextItems(separated)

    expect(separatedPages).toHaveLength(2)
    expect(separatedPages[0]!.some((item) => item.text.trim() === "Header A")).toBe(true)
    expect(separatedPages[1]!.some((item) => item.text.trim() === "Header B")).toBe(true)
  })

  it("uses each section's page size, header, and inherited footer", async () => {
    const header = (text: string) =>
      `<?xml version="1.0"?><w:hdr ${DOCX_NAMESPACES}><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:hdr>`
    const footer =
      `<?xml version="1.0"?><w:ftr ${DOCX_NAMESPACES}><w:p><w:r><w:t>Page </w:t></w:r>` +
      '<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple>' +
      '<w:r><w:t> of </w:t></w:r><w:fldSimple w:instr="NUMPAGES"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>'
    const firstSection =
      `<w:p><w:pPr><w:sectPr><w:headerReference w:type="default" r:id="rIdHeaderA"/><w:footerReference w:type="default" r:id="rIdFooterA"/>` +
      `<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:pPr>` +
      `<w:r><w:t>Portrait body</w:t></w:r></w:p>`
    const secondSection =
      `<w:p><w:r><w:t>Landscape body</w:t></w:r></w:p>` +
      `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeaderB"/><w:pgSz w:w="15840" w:h="12240"/>` +
      `<w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>`
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>${firstSection}${secondSection}</w:body></w:document>`,
      ),
      "word/header1.xml": strToU8(header("Portrait header")),
      "word/header2.xml": strToU8(header("Landscape header")),
      "word/footer1.xml": strToU8(footer),
      "word/_rels/document.xml.rels": strToU8(
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rIdHeaderA" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
          '<Relationship Id="rIdFooterA" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
          '<Relationship Id="rIdHeaderB" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>' +
          "</Relationships>",
      ),
    })
    const pdf = convert_docx_to_pdf(docx)
    const loaded = await PDFDocument.load(pdf)
    const pages = await extractPdfText(pdf)

    expect(loaded.getPageCount()).toBe(2)
    expect(loaded.getPage(0).getWidth()).toBeCloseTo(612, 1)
    expect(loaded.getPage(0).getHeight()).toBeCloseTo(792, 1)
    expect(loaded.getPage(1).getWidth()).toBeCloseTo(792, 1)
    expect(loaded.getPage(1).getHeight()).toBeCloseTo(612, 1)
    expect(pages[0]).toContain("Portrait body")
    expect(pages[0]).toContain("Portrait header")
    expect(pages[0]).toContain("Page 1 of 2")
    expect(pages[1]).toContain("Landscape body")
    expect(pages[1]).toContain("Landscape header")
    expect(pages[1]).toContain("Page 2 of 2")
  })

  it("applies numbering start overrides for separate list instances", async () => {
    const paragraph = (numId: number, text: string) =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`
    const numbering =
      `<?xml version="1.0"?><w:numbering ${DOCX_NAMESPACES}>` +
      `<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum>` +
      `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
      `<w:num w:numId="2"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride></w:num>` +
      `</w:numbering>`
    const docx = makeRawDocx(
      paragraph(1, "Item one") +
        paragraph(1, "Item two") +
        paragraph(2, "Item five") +
        paragraph(2, "Item six"),
      { "word/numbering.xml": strToU8(numbering) },
    )
    const text = (await extractPdfText(convert_docx_to_pdf(docx))).join(" ")

    expect(text).toMatch(/1\.\s*Item one/)
    expect(text).toMatch(/2\.\s*Item two/)
    expect(text).toMatch(/5\.\s*Item five/)
    expect(text).toMatch(/6\.\s*Item six/)
  })

  it("applies table style borders, banded fills, and first-row shading", async () => {
    const styles =
      `<?xml version="1.0"?><w:styles ${DOCX_NAMESPACES}>` +
      `<w:style w:type="table" w:styleId="GridBlue"><w:name w:val="Grid Blue"/><w:tblPr><w:tblBorders>` +
      `<w:top w:val="single" w:sz="8" w:color="FF0000"/><w:left w:val="single" w:sz="8" w:color="FF0000"/>` +
      `<w:bottom w:val="single" w:sz="8" w:color="FF0000"/><w:right w:val="single" w:sz="8" w:color="FF0000"/>` +
      `<w:insideH w:val="single" w:sz="8" w:color="FF0000"/><w:insideV w:val="single" w:sz="8" w:color="FF0000"/>` +
      `</w:tblBorders></w:tblPr>` +
      `<w:tblStylePr w:type="firstRow"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/></w:tcPr></w:tblStylePr>` +
      `<w:tblStylePr w:type="band1Horz"><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/></w:tcPr></w:tblStylePr>` +
      `</w:style></w:styles>`
    const row = (left: string, right: string) =>
      `<w:tr><w:tc><w:p><w:r><w:t>${left}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>${right}</w:t></w:r></w:p></w:tc></w:tr>`
    const docx = makeRawDocx(
      `<w:tbl><w:tblPr><w:tblStyle w:val="GridBlue"/>` +
        `<w:tblLook w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="0"/></w:tblPr>` +
        `<w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="3600"/></w:tblGrid>` +
        `${row("Head A", "Head B")}${row("Body A", "Body B")}${row("Body C", "Body D")}</w:tbl>`,
      { "word/styles.xml": strToU8(styles) },
    )
    const pdf = convert_docx_to_pdf(docx)
    const text = (await extractPdfText(pdf)).join(" ")
    const content = pdfDecompressedStreams(pdf).join("\n")

    expect(text).toContain("Head A")
    expect(text).toContain("Body D")
    expect(content).toContain("0.8509804 0.8862745 0.9529412 rg")
    expect(content).toContain("0.93333334 0.93333334 0.93333334 rg")
    expect(content).toContain("1.0 0.0 0.0 RG")
  })

  it("wraps text around a tight wrap polygon instead of its bounding box", async () => {
    const image = readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url))
    const polygonImage =
      '<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="1270000" cy="360000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapThrough wrapText="bothSides"><wp:wrapPolygon edited="0"><wp:start x="0" y="0"/><wp:lineTo x="10800" y="0"/><wp:lineTo x="10800" y="21600"/><wp:lineTo x="0" y="21600"/><wp:lineTo x="0" y="0"/></wp:wrapPolygon></wp:wrapThrough><wp:docPr id="1" name="Polygon"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing>'
    const wrapped = makeRawDocx(
      `<w:p><w:r><w:t>Before polygon float.</w:t></w:r><w:r>${polygonImage}</w:r></w:p>` +
        `<w:p><w:r><w:t>Beside polygon float.</w:t></w:r></w:p>` +
        `<w:p><w:r><w:t>After polygon float.</w:t></w:r></w:p>`,
      {
        "word/_rels/document.xml.rels": strToU8(
          '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>',
        ),
        "word/media/image1.png": new Uint8Array(image),
      },
    )
    const items = (await pdfTextItems(convert_docx_to_pdf(wrapped)))[0]!
    const beside = items.find((item) => item.text.startsWith("Beside polygon"))
    const after = items.find((item) => item.text.startsWith("After polygon"))

    expect(beside?.x).toBeCloseTo(122, 0)
    expect(after?.x).toBeCloseTo(72, 0)
  })

  it("wraps text beside square floating images and flows two-column sections", async () => {
    const image = readFileSync(new URL("../../support/fixtures/palette.png", import.meta.url))
    const floatingImage =
      '<w:drawing><wp:anchor distT="0" distB="0" distL="91440" distR="91440" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="1270000" cy="1270000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/><wp:docPr id="1" name="Float"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="img"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1270000" cy="1270000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing>'
    const long =
      "Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua Ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur"
    const wrapped = makeRawDocx(
      `<w:p><w:r><w:t>Before square float.</w:t></w:r><w:r>${floatingImage}</w:r></w:p>` +
        `<w:p><w:r><w:t>${long}</w:t></w:r></w:p>` +
        `<w:p><w:r><w:t>After square float.</w:t></w:r></w:p>`,
      {
        "word/_rels/document.xml.rels": strToU8(
          '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>',
        ),
        "word/media/image1.png": new Uint8Array(image),
      },
    )
    const wrappedItems = (await pdfTextItems(convert_docx_to_pdf(wrapped)))[0]!
    const beside = wrappedItems.find((item) => item.text.startsWith("Lorem ipsum"))
    const after = wrappedItems.find((item) => item.text.startsWith("After square"))

    expect(beside?.x).toBeGreaterThan(150)
    expect(after?.x).toBeCloseTo(72, 0)

    const paragraphs = Array.from(
      { length: 24 },
      (_, index) =>
        `<w:p><w:r><w:t>Column paragraph ${index + 1}. The quick brown fox jumps over the lazy dog and fills the column with enough text to wrap over several lines in this section.</w:t></w:r></w:p>`,
    ).join("")
    const columns = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
          `${paragraphs}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/><w:cols w:num="2" w:space="720"/></w:sectPr>` +
          `</w:body></w:document>`,
      ),
    })
    const columnItems = (await pdfTextItems(convert_docx_to_pdf(columns)))[0]!
    const leftColumn = columnItems.find((item) => item.text.includes("Column paragraph 1."))
    const rightColumn = columnItems.find((item) => item.text.includes("Column paragraph 10."))

    expect(leftColumn?.x).toBeCloseTo(72, 0)
    expect(rightColumn?.x).toBeCloseTo(72 + 216 + 36, 0)
  })

  it("applies unequal column widths and re-flows a paragraph across columns", async () => {
    const word = "abcdefghijklmnopqrst"
    const long = Array.from({ length: 150 }, () => word).join(" ")
    const cols =
      '<w:cols w:num="2" w:equalWidth="0">' +
      '<w:col w:w="4680" w:space="720"/><w:col w:w="3960" w:space="720"/></w:cols>'
    const docx = zipSync({
      "word/document.xml": strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${DOCX_NAMESPACES}><w:body>` +
          `<w:p><w:r><w:t>${long}</w:t></w:r></w:p>` +
          `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>${cols}</w:sectPr>` +
          `</w:body></w:document>`,
      ),
    })
    const pages = await pdfTextItems(convert_docx_to_pdf(docx))
    const items = pages.flat()
    const wide = items.filter((item) => Math.abs(item.x - 72) < 1)
    const narrow = items.filter((item) => Math.abs(item.x - 342) < 1)

    expect(wide.length).toBeGreaterThan(0)
    expect(narrow.length).toBeGreaterThan(0)
    expect(items).toHaveLength(wide.length + narrow.length)
    expect(wide.every((item) => item.x + item.width <= 72 + 234 + 0.5)).toBe(true)
    expect(narrow.every((item) => item.x + item.width <= 342 + 198 + 0.5)).toBe(true)
    expect(wide.some((item) => item.text.split(" ").length === 2)).toBe(true)
    // Two words fit the 234pt column but not the 198pt one, so re-flow keeps
    // every line in the narrower column to a single word.
    expect(narrow.every((item) => item.text.split(" ").length === 1)).toBe(true)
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
