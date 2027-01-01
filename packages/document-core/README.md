# document-core

DOCX to Markdown extraction written in Blood and compiled to WebAssembly.

- Reads `word/document.xml` through Blood's `zip` package without expanding
  unrelated media entries.
- Parses WordprocessingML with the flat XML DOM arena shared with the Word PDF
  core.
- Emits Markdown headings from direct outline levels or heading styles,
  bold/italic/code runs, list items, and tables, and escapes Markdown control
  characters.
- Resolves list markers from `word/numbering.xml` when the archive has it:
  `w:numFmt` other than `bullet` or `none` writes `1. `, everything else and
  every unknown or missing definition keeps `-`, and `w:ilvl` indents nested
  items by four spaces per level. `w:numId` 0 disables numbering.
- Pads a table cell whose `w:tcPr` carries `w:gridSpan` with empty cells so the
  later cells of the row stay in their columns. Markdown cannot express merged
  cells; heading numbering, style-inherited numbering, and vertical merges are
  not reconstructed.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
