import { zipSync, strToU8, strFromU8, unzipSync } from "fflate"
import { beforeAll, describe, expect, it } from "vitest"

import { convertMarkdownToWord } from "@/features/markdown-to-word/process"
import { extractMarkdownFromDocx } from "@/features/word-to-markdown/document"
import {
  convertWordToMarkdown,
  convertWordToMarkdownBatch,
} from "@/features/word-to-markdown/process"
import { markdownToPlainText, parseMarkdown } from "@/libs/utils/markdown"
import { initDocumentCore } from "../../support/document"

beforeAll(initDocumentCore)

describe("Markdown document conversion", () => {
  it("parses common Markdown blocks and inline formatting", () => {
    const source = [
      "# A heading",
      "",
      "A **bold** and *italic* sentence with a [link](https://example.com).",
      "",
      "- first item",
      "- second item",
      "",
      "| Name | Value |",
      "| --- | --- |",
      "| paper | 12 |",
      "",
      "```txt",
      "code sample",
      "```",
    ].join("\n")
    const blocks = parseMarkdown(source)

    expect(blocks.map((block) => block.type)).toEqual([
      "heading",
      "paragraph",
      "list",
      "list",
      "table",
      "code",
    ])
    expect(blocks[1]).toMatchObject({
      runs: [
        { text: "A " },
        { text: "bold", bold: true },
        { text: " and " },
        { text: "italic", italics: true },
        { text: " sentence with a " },
        { text: "link", link: "https://example.com" },
        { text: "." },
      ],
    })
    expect(markdownToPlainText(source)).toContain("paper | 12")
    expect(markdownToPlainText(source)).toContain("code sample")
  })

  it("round-trips headings, emphasis, lists, tables and code through DOCX", async () => {
    const source = [
      "# Conversion notes",
      "",
      "Keep **important** details and *small* notes for round-trip validation.",
      "",
      "- first item",
      "- second item",
      "",
      "| Format | Result |",
      "| --- | --- |",
      "| Markdown | DOCX |",
      "",
      "```",
      "const value = 1",
      "```",
    ].join("\n")
    const word = await convertMarkdownToWord({ markdown: source })
    const restored = await convertWordToMarkdown(new File([word.blob], "notes.docx"))
    const markdown = await restored.blob.text()

    expect(word.fileName).toBe("document.docx")
    expect(restored.fileName).toBe("notes.md")
    expect(restored.text).toBe(markdown)
    expect(markdown).toContain("# Conversion notes")
    expect(markdown).toContain("**important**")
    expect(markdown).toContain("*small*")
    expect(markdown).toContain("round-trip validation.")
    expect(markdown).toContain("- first item")
    expect(markdown).toContain("| Format | Result |")
    expect(markdown).toContain("const value = 1")
  })

  it("rejects blank Markdown and corrupt DOCX at the conversion boundaries", async () => {
    await expect(convertMarkdownToWord({ markdown: " \n\t" })).rejects.toMatchObject({
      _tag: "MarkdownToWordError",
    })
    await expect(
      convertWordToMarkdown(new File(["not a ZIP"], "notes.docx")),
    ).rejects.toMatchObject({
      _tag: "WordToMarkdownError",
    })
  })

  it("packages duplicate names without losing either document when another file fails", async () => {
    const [first, second] = await Promise.all([
      convertMarkdownToWord({ markdown: "# First document" }),
      convertMarkdownToWord({ markdown: "# Second document" }),
    ])
    const result = await convertWordToMarkdownBatch([
      new File([first.blob], "notes.docx"),
      new File(["invalid"], "broken.docx"),
      new File([second.blob], "NOTES.docx"),
    ])
    const entries = unzipSync(new Uint8Array(await result.blob.arrayBuffer()))

    expect(result.completed).toBe(2)
    expect(result.failures).toMatchObject([{ index: 1, name: "broken.docx" }])
    expect(Object.keys(entries)).toEqual(["notes.md", "NOTES-2.md"])
    expect(strFromU8(entries["notes.md"]!)).toBe("# First document")
    expect(strFromU8(entries["NOTES-2.md"]!)).toBe("# Second document")
  })

  it("extracts the document XML without expanding unrelated package entries", async () => {
    const documentXml = strToU8(
      "<w:document><w:body><w:p><w:r><w:t>Readable text</w:t></w:r></w:p></w:body></w:document>",
    )
    const archive = zipSync({
      "word/document.xml": documentXml,
      "word/media/image1.png": new Uint8Array(1024),
    })

    expect(await extractMarkdownFromDocx(archive)).toBe("Readable text")
  })
})
