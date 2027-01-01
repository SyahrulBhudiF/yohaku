# vectorizer-core

RGBA image to SVG tracer written in Blood and compiled to WebAssembly for
Yohaku's image converter.

- Quantizes colors with deterministic palette sampling and iterative k-means
  clustering. Opaque images reuse an RGB555 histogram and lookup table, and
  images with mixed alpha aggregate repeated RGBA colors first. High-entropy
  mixed-alpha images use a per-pixel pass. Nearest-palette searches compare
  four entries at a time with `u8x16` SIMD when the palette has at least four
  colors.
- Groups pixels by color in row-major order and builds each color layer from
  its pixel list. Traces layers with marching-squares edge nodes, interpolates
  midpoints, adds right-angle nodes for the line preset, and fits straight or
  quadratic segments with ImageTracer-compatible `ltres` and `qtres` thresholds.
- Emits one even-odd path per color, preserving holes and alpha opacity. The
  line preset separates identical grid samples with the farthest pixel so the
  border stays in the output.

## Performance

Median WASM timings from `pnpm bench` on a 2 vCPU Intel Xeon orb running
Node.js 26.15, tracing synthetic fixtures defined in
`apps/web/tests/libs/utils/vectorizer.bench.ts` without browser decoding or canvas work:

| Preset   | Fixture                          | Median |
| -------- | -------------------------------- | -----: |
| High     | 1024 × 1024 gradient/noise photo | 102 ms |
| Balanced | 1024 × 1024 gradient/noise photo |  61 ms |
| Line     | 1024 × 1024 gradient/noise photo |  27 ms |
| High     | 512 × 512 gradient/noise photo   |  34 ms |
| High     | 512 × 512 transparent graphic    |  10 ms |
| High     | 512 × 512 flat card              | 4.9 ms |

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
