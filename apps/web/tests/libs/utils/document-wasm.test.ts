import {
  AlignmentType,
  Document,
  LevelFormat,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
} from "docx"
import { beforeAll, describe, expect, it } from "vitest"

import { extractMarkdownFromDocxWasm } from "@/libs/utils/document-wasm"
import { initDocumentCore } from "../../support/document"

beforeAll(initDocumentCore)

const pack = async (document: Document) => new Uint8Array(await Packer.toBuffer(document))

describe("Blood document core", () => {
  it("keeps bulleted lists from Word numbering as Markdown bullets", async () => {
    const bytes = await pack(
      new Document({
        sections: [
          {
            children: [
              new Paragraph({ text: "first item", bullet: { level: 0 } }),
              new Paragraph({ text: "second item", bullet: { level: 0 } }),
            ],
          },
        ],
      }),
    )
    const markdown = await extractMarkdownFromDocxWasm(bytes)

    expect(markdown).toBe("- first item\n\n- second item")
  })

  it("writes ordered list markers and nesting from a numbering definition", async () => {
    const bytes = await pack(
      new Document({
        numbering: {
          config: [
            {
              reference: "steps",
              levels: [
                {
                  level: 0,
                  format: LevelFormat.DECIMAL,
                  text: "%1.",
                  alignment: AlignmentType.START,
                },
                {
                  level: 1,
                  format: LevelFormat.DECIMAL,
                  text: "%2.",
                  alignment: AlignmentType.START,
                },
              ],
            },
          ],
        },
        sections: [
          {
            children: [
              new Paragraph({
                text: "step one",
                numbering: { reference: "steps", level: 0, instance: 0 },
              }),
              new Paragraph({
                text: "step two",
                numbering: { reference: "steps", level: 0, instance: 0 },
              }),
              new Paragraph({
                text: "detail",
                numbering: { reference: "steps", level: 1, instance: 0 },
              }),
            ],
          },
        ],
      }),
    )
    const markdown = await extractMarkdownFromDocxWasm(bytes)

    expect(markdown).toBe("1. step one\n\n1. step two\n\n    1. detail")
  })

  it("pads horizontally merged table cells so later cells keep their columns", async () => {
    const bytes = await pack(
      new Document({
        sections: [
          {
            children: [
              new Table({
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({ children: [new Paragraph("A")] }),
                      new TableCell({ children: [new Paragraph("B")] }),
                      new TableCell({ children: [new Paragraph("C")] }),
                    ],
                  }),
                  new TableRow({
                    children: [
                      new TableCell({ columnSpan: 2, children: [new Paragraph("Wide")] }),
                      new TableCell({ children: [new Paragraph("Last")] }),
                    ],
                  }),
                ],
              }),
            ],
          },
        ],
      }),
    )
    const markdown = await extractMarkdownFromDocxWasm(bytes)

    expect(markdown).toBe("| A | B | C |\n| --- | --- | --- |\n| Wide |  | Last |")
  })
})
