# tabular-core

CSV, JSON, and XLSX table conversion written in Blood and compiled to
WebAssembly.

- CSV parsing and writing keep cells in one flat UTF-8 arena with `Cell` and
  `RowInfo` records.
- JSON conversion streams through `std.json.Cursor`, preserving first-seen
  column order and compact nested objects or arrays.
- XLSX writing emits minimal OOXML packages through Blood's `zip` package, with
  typed cells (inline strings, numbers, booleans) and column widths. Widths
  count display cells, so East Asian wide and fullwidth code points count two
  and the default width is 12.
- XLSX reading parses workbooks, relationships, shared strings, inline strings,
  numbers, booleans, and error cells through Blood's `zip` and `xml` packages.
  Merged cells propagate the top-left value to covered cells within the table.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
