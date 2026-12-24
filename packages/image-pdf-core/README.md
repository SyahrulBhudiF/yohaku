# image-pdf-core

Blood/WASM image-only PDF writer.

PNG inputs are decoded with Blood's `image` package, Flate-compressed with
`std.compress.deflate`, and embedded as RGB with an optional SMask for alpha.
JPEG inputs stay DCT-encoded and are embedded byte-for-byte. Page geometry
supports `fit` and A4 page sizes.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
