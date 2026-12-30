# barcode-core

Code 128, EAN-13 and UPC-A barcode encoder and scanner written in Blood and
compiled to WebAssembly for Yohaku's barcode tool.

- Encodes normalized Code 128, EAN-13 and UPC-A values into SVG or PNG.
- Scans RGBA images by sampling horizontal and vertical scanlines and matching
  run lengths for Code 128, EAN-13 and UPC-A, including checksum validation.
- Uses Blood's `image` package for PNG output.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.25, Clang 16+, and `wasm-ld`.
