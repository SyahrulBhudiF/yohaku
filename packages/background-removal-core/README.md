# background-removal-core

Fast, non-AI background removal for uniform studio backgrounds.

Written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.
The core samples the image border for the dominant background colour, grows a
border-connected mask within a tight colour tolerance, extends it along the
background colour ray to remove neutral shadows, feathers the matte with a
one-pixel box blur, and de-spills edge pixels against the background colour. It
returns a new RGBA buffer; the browser decodes and encodes the PNG.

This is a colour-key matte, not a semantic segmenter. It is fast and predictable
for product/studio shots with a uniform border. Complex scenes need a trimap
(GrabCut/closed-form matting) or a learned model.

The Blood core is pure, so it needs no services, and reports empty images, oversized
inputs, short buffers, and missing backgrounds as typed `InvalidInput` failures. The
Wasm export catches them and returns an empty result, matching the JavaScript API.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
