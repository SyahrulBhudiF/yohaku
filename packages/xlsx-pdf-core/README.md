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
- `font.blood`: TrueType reader for the optional embedded Unicode font.
- `render.blood`: text encoding, PDF content streams, and compression.
- `wasm.blood`: the Wasm exports only.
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
- Text defaults to standard Helvetica with WinAnsi encoding. Characters outside
  Windows-1252 render as `?` unless the caller passes a font.
- `convert_xlsx_to_pdf(bytes, page_size, orientation, font)` takes an optional
  TrueType font with `glyf` outlines. Strings that hold a character Windows-1252
  cannot encode and the font can draw are written as Identity-H text with a
  Type0/CIDFontType2 font: the glyph id is the font's own glyph id, `/W` reports
  the font's advances, and a ToUnicode CMap maps the glyphs back for copying and
  text extraction. Truncation in those cells measures real advances, so
  full-width ideographs fit their column.
- The font is embedded in full, without subsetting, so a Latin, Greek, and
  Cyrillic TrueType font adds about 0.4 MB to a PDF that needs it. Sheets whose
  text fits Windows-1252 produce byte-identical output with or without a font.
  CFF (`OTTO`) fonts and font collections are rejected and fall back to
  Windows-1252. The width and ToUnicode tables name at most 4,096 glyphs.
  Chinese, Japanese, and Korean need a CJK font that the caller supplies; none
  ships with the app.
- Merged cell ranges render the top-left value across the combined columns;
  merged borders, fills, alignment, and wrapping are not reproduced. Charts,
  images, conditional formatting, and number formats are not reproduced. This
  is a clean table export, not a spreadsheet renderer.
