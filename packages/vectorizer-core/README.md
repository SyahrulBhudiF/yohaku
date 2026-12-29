# vectorizer-core

RGBA image to SVG tracer written in Blood and compiled to WebAssembly for
Yohaku's image converter.

- Quantizes colors with deterministic palette sampling and iterative k-means
  clustering. Opaque images reuse an RGB555 histogram and lookup table, and
  images with mixed alpha aggregate repeated RGBA colors first.
- Groups pixels by color in row-major order and builds each color layer from
  its pixel list. Traces layers with marching-squares edge nodes, interpolates
  midpoints, adds right-angle nodes for the line preset, and fits straight or
  quadratic segments with ImageTracer-compatible `ltres` and `qtres` thresholds.
- Emits one even-odd path per color, preserving holes and alpha opacity. The
  line preset separates identical grid samples with the farthest pixel so the
  border stays in the output.

## Performance

Median WASM timings from 9 runs in Node.js 26 on a 2 vCPU Intel Xeon Amp orb,
tracing inputs directly:

| Preset   | 512 × 512 photo | 1024 × 1024 photo |
| -------- | --------------: | ----------------: |
| High     |           29 ms |             67 ms |
| Balanced |           18 ms |             48 ms |
| Line     |            7 ms |             23 ms |

A 512 × 512 transparent graphic takes 7 ms at High, and a flat card takes
5 ms.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.25, Clang 16+, and `wasm-ld`.
