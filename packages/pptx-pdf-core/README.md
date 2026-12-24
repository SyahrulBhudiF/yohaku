# pptx-pdf-core

Blood/WASM PPTX → PDF core for Yohaku. It reads the OOXML presentation package
with Blood's `zip` and `xml` packages, parses slides into flat shape, paragraph,
and run records, and writes one PDF page per slide.

The renderer covers slide size and order, backgrounds, preset shapes, solid and
gradient fills, lines, images with cropping and alpha, tables, and styled text.
Charts, SmartArt, 3D transforms, embedded video, animations, and legacy `.ppt`
files are not rendered.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
