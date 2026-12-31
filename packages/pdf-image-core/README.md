# pdf-image-core

PDF image XObject decoder written in Blood and compiled to WebAssembly.

- Inflates FlateDecode streams (zlib or raw deflate) with
  `std.compress.deflate`.
- Undoes TIFF predictor 2 and PNG predictors 10-15 in place.
- Expands grayscale, RGB, and indexed color palettes to RGBA for JPEG
  re-encoding in PDF compression.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
