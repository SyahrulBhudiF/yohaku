# tiff-core

Baseline TIFF encoder and decoder written in Blood and compiled to WebAssembly.

- Encodes RGBA pixels as an uncompressed little-endian baseline TIFF.
- Decodes little- and big-endian TIFFs with chunky strips, Deflate, PackBits,
  and TIFF LZW compression, horizontal predictor 2, 1/2/4/8/16-bit samples,
  grayscale, RGB, RGBA, and indexed palettes.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.25, Clang 16+, and `wasm-ld`.
