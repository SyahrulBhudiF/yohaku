# word-pdf-core

Blood/WASM DOCX → PDF core for Yohaku. It reads the OOXML package with Blood's
`zip`, `xml`, and `image` packages and writes a paginated PDF.

It supports page size and margins from the final document section, styles and
headings, inline bold/italic/underline/colour/font, alignment, paragraph
spacing with collapsed space between paragraphs, justified paragraphs,
auto/exact/at-least line spacing, indents, custom left/center/right/decimal tab
stops with default tab spacing, explicit and automatic page breaks, bullet and
numbered lists with level indents, tables with cell fills, borders, horizontal
and vertical cell merges, cell images, nested tables, inline PNG/JPEG images,
tables in default headers and footers, and `PAGE`/`NUMPAGES` fields.

Layout uses WinAnsi width and line metrics from the Carlito and Liberation
families, matching Calibri, Arial, Times New Roman, and Courier New. DOCX
`theme1.xml` theme fonts and `fontTable.xml` alt names are resolved.
Embedded TrueType document fonts are deobfuscated from `.odttf` with the
`fontKey` GUID and embedded in the PDF as full fonts without subsetting.
Non-embedded fonts are drawn with the standard PDF Type1 families and
horizontally scaled to the layout width.

Limitations:

- Embedded CFF/OpenType fonts and font collections fall back to the metric
  families.
- Charts, SmartArt, math, footnotes/endnotes, comments, text boxes, VML
  pictures, and embedded OLE objects are not rendered.
- Tracked changes render the final text: insertions are kept and deletions are
  skipped; formatting revisions are ignored.
- Only the final section's page setup is used. Multiple sections, mixed page
  sizes or orientations, and multi-column layouts are not rendered, and section
  breaks do not start a new page.
- Lists support bullet, decimal, roman, and letter formats from the level
  definition; list overrides and complex multilevel restart rules are not
  supported.
- Table styles are not rendered.
- Vertically merged cells stretch across their spanned rows; continuation cells
  are skipped. Bar tabs are ignored.
- Floating images are treated as inline block images.
- Kerning, ligatures, RTL text, and complex script shaping are not applied.
  Characters outside WinAnsi render as `?`.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
