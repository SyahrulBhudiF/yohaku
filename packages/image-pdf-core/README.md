# image-pdf-core

Blood/WASM image-only PDF writer.

PNG inputs are decoded with Blood's `image` package, Flate-compressed with
`std.compress.deflate`, and embedded as RGB with an optional SMask for alpha.
JPEG inputs stay DCT-encoded and are embedded byte-for-byte. The image object
names the colour space that matches the JPEG frame header: one component is
`DeviceGray`, three are `DeviceRGB`, and four are `DeviceCMYK`. A four-component
JPEG with an Adobe APP14 segment also gets `/Decode [1 0 1 0 1 0 1 0]`, because
Adobe stores inverted ink values. Page geometry supports `fit` and A4 page
sizes.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
