import { readFileSync } from "node:fs"

import { PDFDocument } from "pdf-lib"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { convertMarkdownToPdf } from "@/features/markdown-to-pdf/process"
import { MAX_MARKDOWN_CHARS } from "@/libs/schemas/document"
import { initSync } from "@/libs/wasm/word-pdf-core/word_pdf_core.js"
import { loadInlineWorker } from "../../support/inline-worker"
import { extractPdfText } from "../../support/pdf"

let inlineWorker: Awaited<ReturnType<typeof loadInlineWorker>>

beforeAll(async () => {
  initSync({
    module: readFileSync(
      new URL("../../../src/libs/wasm/word-pdf-core/word_pdf_core_bg.wasm", import.meta.url),
    ),
  })
  inlineWorker = await loadInlineWorker(() => import("@/features/word-to-pdf/worker"))
  vi.stubGlobal("Worker", inlineWorker)
})

afterAll(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("Markdown to PDF process", () => {
  it("converts headings, prose, and table cells into a searchable PDF", async () => {
    const markdown = [
      "# Field report",
      "",
      "Inspect the **café inventory** before closing.",
      "",
      "| Item | Count |",
      "| --- | --- |",
      "| Notebooks | 17 |",
    ].join("\n")
    const output = await convertMarkdownToPdf({ markdown })
    const bytes = new Uint8Array(await output.blob.arrayBuffer())
    const pdf = await PDFDocument.load(bytes)

    expect(output).toMatchObject({
      fileName: "document.pdf",
      inputBytes: Buffer.byteLength(markdown),
      outputBytes: output.blob.size,
    })
    expect(output.blob.type).toBe("application/pdf")
    expect(pdf.getPageCount()).toBe(1)
    expect(await extractPdfText(bytes)).toEqual([
      "Field report Inspect the café inventory before closing. Item Count Notebooks 17",
    ])
  })

  it("rejects structurally invalid, blank, and over-limit Markdown without posting work", async () => {
    const postMessage = vi.spyOn(inlineWorker.prototype, "postMessage")

    for (const [input, message] of [
      [{ markdown: 42 }, "Enter valid Markdown text to convert."],
      [{ markdown: " \n\t " }, "Enter Markdown text to convert."],
      [{ markdown: "a".repeat(MAX_MARKDOWN_CHARS + 1) }, "Enter valid Markdown text to convert."],
    ] as const) {
      await expect(convertMarkdownToPdf(input)).rejects.toMatchObject({
        _tag: "MarkdownToPdfError",
        message,
      })
    }

    expect(postMessage).not.toHaveBeenCalled()
  })
})
