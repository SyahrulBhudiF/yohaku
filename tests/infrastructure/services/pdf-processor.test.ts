import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { beforeAll } from "vitest"

import { PdfProcessor } from "@/infrastructure/services/pdf-processor"
import { initImageCodecs, makePng } from "../../support/image-codecs"
import { initImagePdf } from "../../support/image-pdf"
import { extractPdfText, fixtureFile } from "../../support/pdf"

beforeAll(async () => {
  await initImageCodecs()
  initImagePdf()
}, 60_000)

const run = <A, E>(effect: Effect.Effect<A, E, PdfProcessor>) =>
  Effect.provide(effect, PdfProcessor.layer)

describe("PdfProcessor", () => {
  it.effect("merges pages in the chosen order", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const a = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const b = yield* Effect.promise(() => fixtureFile("b.pdf"))
        const merged = yield* processor.mergePages([
          { fileId: "b", file: b, pageNumber: 1, password: undefined },
          { fileId: "a", file: a, pageNumber: 2, password: undefined },
          { fileId: "a", file: a, pageNumber: 1, password: undefined },
        ])

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(merged)), [
          "b page 1",
          "a page 2",
          "a page 1",
        ])
      }),
    ),
  )

  it.effect("losslessly compresses a PDF and preserves its text and pages", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const result = yield* processor.compress(file)
        const output = new Uint8Array(result.data)

        assert.strictEqual(result.inputBytes, file.size)
        assert.strictEqual(result.outputBytes, output.byteLength)
        assert.strictEqual(result.pages, 3)
        assert.deepEqual(yield* Effect.promise(() => extractPdfText(output)), [
          "a page 1",
          "a page 2",
          "a page 3",
        ])
      }),
    ),
  )

  it.effect("compresses an encrypted PDF with a password", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const result = yield* processor.compress(file, { password: "secret" })

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(result.data, "secret")), [
          "enc page 1",
          "enc page 2",
        ])
      }),
    ),
  )

  it.effect("rejects compression with an incorrect password", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const error = yield* Effect.flip(processor.compress(file, { password: "wrong" }))

        assert.strictEqual(error._tag, "PdfPasswordError")
      }),
    ),
  )

  it.effect("extracts selected pages in ascending page order", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const extracted = yield* processor.extractPages(file, [1, 3])

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(extracted)), [
          "a page 1",
          "a page 3",
        ])
      }),
    ),
  )

  it.effect("rejects extraction of a page outside the document", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const error = yield* Effect.flip(processor.extractPages(file, [4]))

        assert.strictEqual(error._tag, "PdfProcessingError")
      }),
    ),
  )

  it.effect("extracts pages from an encrypted PDF with a password", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const extracted = yield* processor.extractPages(file, [2], "secret")

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(extracted, "secret")), [
          "enc page 2",
        ])
      }),
    ),
  )

  it.effect("reorders and removes pages", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const output = yield* processor.reorganizePages(file, [
          { pageNumber: 3, rotation: 0 },
          { pageNumber: 1, rotation: 0 },
        ])

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(output)), [
          "a page 3",
          "a page 1",
        ])
      }),
    ),
  )

  it.effect("rotates pages while preserving the selected page order", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const output = yield* processor.reorganizePages(file, [
          { pageNumber: 2, rotation: 90 },
          { pageNumber: 1, rotation: 0 },
        ])
        const { PDFDocument } = yield* Effect.promise(() => import("pdf-lib"))
        const document = yield* Effect.promise(() => PDFDocument.load(output))

        assert.strictEqual(document.getPageCount(), 2)
        assert.strictEqual(document.getPage(0).getRotation().angle, 90)
        assert.strictEqual(document.getPage(1).getRotation().angle, 0)
        assert.deepEqual(yield* Effect.promise(() => extractPdfText(output)), [
          "a page 2",
          "a page 1",
        ])
      }),
    ),
  )

  it.effect("rejects an empty or repeated page order", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const empty = yield* Effect.flip(processor.reorganizePages(file, []))
        const repeated = yield* Effect.flip(
          processor.reorganizePages(file, [
            { pageNumber: 1, rotation: 0 },
            { pageNumber: 1, rotation: 0 },
          ]),
        )

        assert.strictEqual(empty._tag, "PdfReorganizationError")
        assert.strictEqual(repeated._tag, "PdfReorganizationError")
      }),
    ),
  )

  it.effect("protects and unlocks a PDF with AES-256", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const protectedPdf = yield* processor.protect(file, "safe-password")

        assert.ok(protectedPdf instanceof Blob)

        assert.deepEqual(
          yield* Effect.promise(() => extractPdfText(protectedPdf, "safe-password")),
          ["a page 1", "a page 2", "a page 3"],
        )

        const unlockedPdf = yield* processor.unlock(
          new File([protectedPdf], "protected.pdf", { type: "application/pdf" }),
          "safe-password",
        )

        assert.ok(unlockedPdf instanceof Blob)

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(unlockedPdf)), [
          "a page 1",
          "a page 2",
          "a page 3",
        ])
      }),
    ),
  )

  it.effect("rejects an incorrect unlock password with a typed error", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const error = yield* Effect.flip(processor.unlock(file, "wrong"))

        assert.strictEqual(error._tag, "PdfPasswordError")
      }),
    ),
  )

  it.effect("splits into chunks", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const a = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const outputs = yield* processor.split({
          mode: "chunks",
          file: a,
          pagesPerFile: 2,
          password: undefined,
        })

        assert.lengthOf(outputs, 2)
        assert.deepEqual(yield* Effect.promise(() => extractPdfText(outputs[0]!.data)), [
          "a page 1",
          "a page 2",
        ])
        assert.deepEqual(yield* Effect.promise(() => extractPdfText(outputs[1]!.data)), [
          "a page 3",
        ])
      }),
    ),
  )

  it.effect("splits custom ranges and names the outputs", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const a = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const outputs = yield* processor.split({
          mode: "ranges",
          file: a,
          ranges: [
            { start: 1, end: 2 },
            { start: 3, end: 3 },
          ],
          password: undefined,
        })

        assert.deepEqual(
          outputs.map((output) => output.name),
          ["pages-1-2.pdf", "pages-3.pdf"],
        )
        assert.deepEqual(yield* Effect.promise(() => extractPdfText(outputs[0]!.data)), [
          "a page 1",
          "a page 2",
        ])
      }),
    ),
  )

  it.effect("splits overlapping and repeated ranges in request order", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const file = yield* Effect.promise(() => fixtureFile("a.pdf"))
        const outputs = yield* processor.split({
          mode: "ranges",
          file,
          ranges: [
            { start: 2, end: 3 },
            { start: 1, end: 2 },
            { start: 2, end: 3 },
          ],
          password: undefined,
        })

        assert.deepEqual(
          outputs.map((output) => output.name),
          ["pages-2-3.pdf", "pages-1-2.pdf", "pages-2-3-2.pdf"],
        )
        const pages = yield* Effect.promise(() =>
          Promise.all(outputs.map((output) => extractPdfText(output.data))),
        )

        assert.deepEqual(pages, [
          ["a page 2", "a page 3"],
          ["a page 1", "a page 2"],
          ["a page 2", "a page 3"],
        ])
      }),
    ),
  )

  it.effect("reads a password-protected PDF", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const encrypted = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const merged = yield* processor.mergePages([
          { fileId: "enc", file: encrypted, pageNumber: 1, password: "secret" },
        ])

        assert.deepEqual(yield* Effect.promise(() => extractPdfText(merged)), ["enc page 1"])
      }),
    ),
  )

  it.effect("fails with PdfPasswordError for a wrong password", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const encrypted = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const error = yield* Effect.flip(
          processor.mergePages([
            { fileId: "enc", file: encrypted, pageNumber: 1, password: "wrong" },
          ]),
        )

        assert.strictEqual(error._tag, "PdfPasswordError")
      }),
    ),
  )

  it.effect("fails with PdfPasswordError when splitting with a wrong password", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const encrypted = yield* Effect.promise(() => fixtureFile("enc.pdf"))
        const error = yield* Effect.flip(
          processor.split({
            mode: "chunks",
            file: encrypted,
            pagesPerFile: 1,
            password: "wrong",
          }),
        )

        assert.strictEqual(error._tag, "PdfPasswordError")
      }),
    ),
  )

  it.effect("creates one PDF page per image and fits the long side", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const png = yield* Effect.promise(() => makePng(120, 80))
        const portrait = yield* Effect.promise(() => makePng(50, 100))
        const padded = new Uint8Array(portrait.length + 7)

        padded.set(portrait, 3)

        const output = yield* processor.imagesToPdf(
          [
            { data: png, format: "png" },
            { data: padded.subarray(3, 3 + portrait.length), format: "png" },
          ],
          "fit",
        )
        const { PDFDocument } = yield* Effect.promise(() => import("pdf-lib"))
        const document = yield* Effect.promise(() => PDFDocument.load(output))
        const page = document.getPage(0)

        assert.strictEqual(document.getPageCount(), 2)
        assert.closeTo(page.getWidth(), 842, 0.5)
        assert.closeTo(page.getHeight(), 561.33, 0.5)
        assert.closeTo(document.getPage(1).getWidth(), 421, 0.5)
        assert.closeTo(document.getPage(1).getHeight(), 842, 0.5)
      }),
    ),
  )

  it.effect("places a landscape image on a landscape A4 page", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const png = yield* Effect.promise(() => makePng(120, 80))
        const output = yield* processor.imagesToPdf([{ data: png, format: "png" }], "a4")
        const { PDFDocument } = yield* Effect.promise(() => import("pdf-lib"))
        const document = yield* Effect.promise(() => PDFDocument.load(output))
        const page = document.getPage(0)

        assert.closeTo(page.getWidth(), 841.89, 0.5)
        assert.closeTo(page.getHeight(), 595.28, 0.5)
      }),
    ),
  )

  it.effect("rejects an empty image list", () =>
    run(
      Effect.gen(function* () {
        const processor = yield* PdfProcessor
        const error = yield* Effect.flip(processor.imagesToPdf([], "fit"))

        assert.strictEqual(error._tag, "PdfProcessingError")
      }),
    ),
  )
})
