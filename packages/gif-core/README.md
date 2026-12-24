# gif-core

Streaming animated GIF89a encoder written in Blood and compiled to WebAssembly
for Yohaku's Video to GIF tool.

- Quantizes each frame with Xiaolin Wu's 3D histogram variance-minimizing quantizer and maps pixels via a flat 32 KB RGB555 lookup table.
- Crops subsequent frames to the changed bounding rectangle and marks unchanged pixels transparent against the reconstructed canvas buffer.
- Keeps allocations reused across frames.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
