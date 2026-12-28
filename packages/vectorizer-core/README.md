# vectorizer-core

RGBA image to SVG tracer written in Blood and compiled to WebAssembly for
Yohaku's image converter.

- Quantizes colors with deterministic palette sampling and iterative k-means
  clustering, using a flat RGB555 lookup table for opaque images.
- Traces each color layer with marching-squares edge nodes, interpolates
  midpoints, enhances right angles for the line preset, and fits straight or
  quadratic segments with ImageTracer-compatible `ltres` and `qtres` thresholds.
- Emits one even-odd path per color, preserving holes and alpha opacity.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.25, Clang 16+, and `wasm-ld`.
