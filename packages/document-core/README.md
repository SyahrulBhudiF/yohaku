# document-core

DOCX to Markdown extraction written in Blood and compiled to WebAssembly.

- Reads `word/document.xml` through Blood's `zip` package without expanding
  unrelated media entries.
- Parses WordprocessingML with the flat XML DOM arena shared with the Word PDF
  core.
- Emits Markdown headings from direct outline levels or heading styles,
  bold/italic/code runs, list items, and tables, and escapes Markdown control
  characters.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
