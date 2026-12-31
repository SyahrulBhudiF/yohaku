# qr-core

QR code encoder and scanner written in Blood and compiled to WebAssembly for
Yohaku's QR tool.

- Encodes UTF-8 text in byte mode with error correction level M and chooses the
  smallest QR version and mask that fit, then renders SVG or PNG.
- Scans RGBA images with Otsu thresholding, finder-pattern detection, affine
  sampling with alignment-pattern homography correction, Reed-Solomon error
  correction, and byte/numeric/alphanumeric payload parsing.
- Uses Blood's `image` package for PNG output.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
