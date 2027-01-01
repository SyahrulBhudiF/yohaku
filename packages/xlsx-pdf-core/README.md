# xlsx-pdf-core

Blood/WASM XLSX → PDF core for Yohaku. It reads the workbook with Blood's `zip`
and `xml` packages and writes a compressed PDF.

## Build

```sh
pnpm wasm:build
pnpm wasm:test
```

`pnpm wasm:build` writes the browser package to
`apps/web/src/libs/wasm/xlsx-pdf-core/`. The generated package is committed so the
Cloudflare build does not need a Blood toolchain. Building needs Blood 0.0.28,
Clang 16+, and `wasm-ld`.

## Modules

- `error.blood`: shared limits and typed errors.
- `model.blood`: flat span arena, sheet data, and page format.
- `parse.blood`: XLSX parsing and cell normalization.
- `layout.blood`: page geometry and column widths/x offsets.
- `render.blood`: text encoding, PDF content streams, and compression.
- `wasm.blood`: the Wasm export only.
- `tests.blood`: native package tests.

## Data-oriented layout

Parsing produces one flat row-major `Vec<Span>` per sheet. Cell text lives in a
single UTF-8 arena per sheet; a `Span` is two `u32`s. Column widths and x offsets
live in separate contiguous `Vec<f32>` arrays, so the render loop walks contiguous
spans and only allocates when a cell is actually truncated or needs a
Windows-1252 conversion. ASCII text is passed to the PDF as a borrowed byte
slice.

## Limits

- XLSX and XLSM only. Formulas use the cached values stored in the workbook.
- 180,000 data rows, 2,048 columns, and 5,000 PDF pages per run.
- The first non-empty row is treated as a header and repeated on every page.
- Standard Helvetica with WinAnsi encoding. Characters outside Windows-1252
  render as `?`; full Unicode needs an embedded font.
- Merged cell ranges render the top-left value across the combined columns;
  merged borders, fills, alignment, and wrapping are not reproduced. Charts,
  images, conditional formatting, and number formats are not reproduced. This
  is a clean table export, not a spreadsheet renderer.
