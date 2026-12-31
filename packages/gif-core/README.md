# gif-core

GIF89a encoder and decoder written in Blood and compiled to WebAssembly for
Yohaku's image converter and Video to GIF tool.

- Streaming animated encoding quantizes each frame with Xiaolin Wu's 3D
  histogram variance-minimizing quantizer and maps pixels via a flat 32 KB
  RGB555 lookup table. Later frames are cropped to the changed rectangle and
  unchanged pixels are marked transparent against the reconstructed canvas.
- Static image encoding writes one quantized global-palette frame for the image
  converter.
- Streaming decoding parses GIF87a/GIF89a streams, decodes LZW sub-blocks,
  applies disposal modes, transparency, local palettes, and interlacing, and
  yields composited RGBA frames.
- Encoder allocations are reused across frames.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
