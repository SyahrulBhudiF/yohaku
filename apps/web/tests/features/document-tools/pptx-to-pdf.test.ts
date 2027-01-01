import { readFileSync } from "node:fs"

import { strToU8, unzipSync, zipSync } from "fflate"
import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"

import { convert_pptx_to_pdf, initSync } from "@/libs/wasm/pptx-pdf-core/pptx_pdf_core.js"

const wasmPath = new URL(
  "../../../src/libs/wasm/pptx-pdf-core/pptx_pdf_core_bg.wasm",
  import.meta.url,
)
const fixturePath = new URL("../../support/fixtures/pptx-to-pdf.pptx", import.meta.url)

initSync({ module: readFileSync(wasmPath) })

const convert = () => convert_pptx_to_pdf(new Uint8Array(readFileSync(fixturePath)))

describe("pptx-pdf-core", () => {
  it("writes one page per slide at the presentation size", async () => {
    const document = await PDFDocument.load(convert())
    const first = document.getPage(0)

    expect(document.getPageCount()).toBe(3)
    expect(first.getWidth()).toBeCloseTo(960, 0)
    expect(first.getHeight()).toBeCloseTo(540, 0)
  })

  it("lists every image on a slide once, however many shapes use them", async () => {
    const files = unzipSync(readFileSync(fixturePath))
    const image = files["ppt/media/image1.png"]!
    const slide =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ` +
      `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" ` +
      `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/>` +
      `</p:nvGrpSpPr><p:grpSpPr/>`
    const rels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" ` +
      `Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" ` +
      `Target="../slideLayouts/slideLayout6.xml"/>`
    const count = 48
    let pictures = ""
    let relationships = ""

    for (let index = 0; index < count; index++) {
      const name = `image${index + 1}.png`
      const rel = `rId${index + 2}`

      if (index > 0) {
        files[`ppt/media/${name}`] = image
      }

      relationships +=
        `<Relationship Id="${rel}" ` +
        `Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" ` +
        `Target="../media/${name}"/>`
      pictures +=
        `<p:pic><p:nvPicPr><p:cNvPr id="${index + 5}" name="Picture ${index + 5}"/>` +
        `<p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rel}"/>` +
        `<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm>` +
        `<a:off x="${457200 + index * 91440}" y="${457200 + index * 91440}"/>` +
        `<a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect">` +
        `<a:avLst/></a:prstGeom></p:spPr></p:pic>`
    }

    files["ppt/slides/slide2.xml"] = strToU8(`${slide}${pictures}</p:spTree></p:cSld></p:sld>`)
    files["ppt/slides/_rels/slide2.xml.rels"] = strToU8(`${rels}${relationships}</Relationships>`)

    const pdf = convert_pptx_to_pdf(zipSync(files))
    const text = Buffer.from(pdf).toString("latin1")
    const document = await PDFDocument.load(pdf)

    expect(document.getPageCount()).toBe(3)

    for (let index = 0; index < count; index++) {
      expect(text.split(`/Im${index} `).length - 1).toBe(1)
    }
  })

  it("rejects files that are not presentation packages", () => {
    expect(() => convert_pptx_to_pdf(new Uint8Array([1, 2, 3]))).toThrow(/readable/)
  })
})
