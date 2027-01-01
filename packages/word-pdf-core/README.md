# word-pdf-core

Blood/WASM DOCX → PDF core for Yohaku. It reads the OOXML package with Blood's
`zip`, `xml`, and `image` packages and writes a paginated PDF.

It supports multiple document sections with their own page sizes, margins,
headers, footers, columns, and page numbering, continuous section breaks that
continue on the previous page when the page setup, columns, and running
headers and footers match, equal and unequal column widths with paragraph
re-flow across columns, styles and headings, inline
bold/italic/underline/colour/font, alignment, paragraph
spacing with collapsed space between paragraphs, justified paragraphs,
auto/exact/at-least line spacing, indents, bar tabs, custom left/center/right/decimal tab
stops with default tab spacing, explicit and automatic page breaks, bullet and
numbered lists with level indents and per-instance start/level overrides,
table styles with borders and conditional fills, tables with cell fills,
borders, horizontal
and vertical cell merges, cell images, nested tables, inline, anchored, and VML
PNG/JPEG images, DrawingML and VML text boxes, tables in default headers and
footers, page-bottom footnotes that split across pages when one is taller than
the page area, endnotes, and `PAGE`/`NUMPAGES` fields.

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
- Charts, SmartArt, math, comments, and embedded OLE objects are not rendered.
  Comments follow Word print layout and stay hidden.
- Square, tight, and through wrapping shrink lines beside anchored objects by
  their bounding box or wrap polygon; wrap distances around tight outlines and
  text before the anchor paragraph are not modelled.
- Footnotes reserve space at the bottom of their referencing page and split at
  line boundaries across continuation pages when one does not fit. Endnotes
  render after the body.
- Complex VML shape styles, gradients, and groups are not rendered.
- Tracked changes render the final text: insertions are kept and deletions are
  skipped; formatting revisions are ignored.
- Continuous section breaks continue on the same page only when page size,
  margins, column layout, and running headers and footers match; a continuous
  break that changes columns or headers starts a new page. Last-page column
  balancing is not rendered.
- Lists support bullet, decimal, roman, and letter formats, per-instance level
  definitions, and start overrides; some complex multilevel restart rules may
  differ.
- Table styles apply table borders and first/last row/column and banded fills
  and borders; style typography, cell margins, and nested style inheritance are
  not applied.
- Vertically merged cells stretch across their spanned rows; continuation cells
  are skipped.
- Kerning, ligatures, RTL text, and complex script shaping are not applied.
  Characters outside WinAnsi render as `?`.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
