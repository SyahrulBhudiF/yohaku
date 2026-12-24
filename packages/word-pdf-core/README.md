# word-pdf-core

Blood/WASM DOCX → PDF core for Yohaku. It reads the OOXML package with Blood's
`zip`, `xml`, and `image` packages and writes a paginated PDF.

It supports page size and margins from the document section, styles and
headings, inline bold/italic/underline/colour/font, alignment and spacing,
indents, explicit and automatic page breaks, bullet and numbered lists,
tables with cell fills and borders, inline PNG/JPEG images, headers and
footers, and `PAGE`/`NUMPAGES` fields. It uses the standard PDF Type1 font
families (Helvetica, Times, Courier) with WinAnsi encoding.

Limitations: embedded document fonts are not loaded, and charts, SmartArt,
math, footnotes, comments, tracked changes, text boxes, columns, nested or
vertically merged tables, and floating images are not rendered. Layout uses
the bundled standard font metrics, so pagination can differ from Microsoft
Word or LibreOffice.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
