# social-media-core

Blood/WASM metadata parsers for public YouTube, Instagram, and Facebook video
links. The browser wrapper (`src/libs/wasm/social-media-core/social_media_core.js`)
runs the same-origin fetch bridge and hands fetched JSON or HTML to the Blood
core, which extracts metadata and downloadable formats.

- Facebook parses the server-rendered progressive MP4 URLs and page metadata,
  with a public embed fallback.
- YouTube parses the innertube player response across Android VR, iOS, TV, and
  Android clients, with visitor data and `signatureTimestamp`; the wrapper
  fetches the player JavaScript and solves `signatureCipher` and `n` parameters
  using the same extraction patterns as ytdown.
- Instagram queries the public GraphQL shortcode document, extracts the
  progressive MP4 plus DASH video/audio representations, resolves share links,
  and falls back to public page/embed HTML parsing.

Private or login-protected content is not supported.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
