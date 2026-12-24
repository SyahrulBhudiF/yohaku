# word-pdf-core

Blood/WASM DOCX → PDF core for Yohaku. It reads `word/document.xml` with Blood's
`zip` and `xml` packages and writes a searchable PDF with wrapped paragraphs,
headings, and explicit page breaks.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
