# social-media-core

Blood/WASM metadata parsers for public Instagram and Facebook video
links. The browser wrapper (`apps/web/src/libs/wasm/social-media-core/social_media_core.js`)
runs the same-origin fetch bridge and hands fetched JSON or HTML to the Blood
core, which extracts metadata and downloadable formats.

- Facebook parses the server-rendered progressive MP4 URLs and page metadata,
  with a public embed fallback.
- Instagram queries `api/graphql` with `doc_id=27128499623469141`
  (`PolarisPostRootQuery`) and the page's CSRF and LSD tokens, reads
  `xdt_api__v1__media__shortcode__web_info.items` (`video_versions`,
  `carousel_media`, captions, and DASH), and still accepts legacy
  `xdt_shortcode_media` responses. Share links resolve through their redirect to
  the canonical post, and failures fall back to public page/embed HTML parsing.

Private or login-protected content is not supported.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.28, Clang 16+, and `wasm-ld`.
