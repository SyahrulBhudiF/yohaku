# social-media-core

Blood/WASM metadata parsers for public YouTube, Instagram, and Facebook video
links. The browser wrapper (`src/libs/wasm/social-media-core/social_media_core.js`)
runs the same-origin fetch bridge and hands fetched JSON or HTML to the Blood
core, which extracts metadata and downloadable formats.

- Facebook parses the server-rendered progressive MP4 URLs and page metadata,
  with a public embed fallback.
- YouTube parses the innertube player response across Android VR, iOS, TV, and
  Android clients, with visitor data and `signatureTimestamp`; the wrapper
  fetches the player JavaScript and solves `signatureCipher` and `n` parameters.
  It tries direct function extraction first, then falls back to the vendored
  yt-dlp EJS solver (`youtube-solver-core.js` and `youtube-solver-lib.js`,
  yt-dlp/ejs 0.9.0, Unlicense with bundled MIT and ISC notices), caching the
  prepared solver per player version.
- Instagram queries `api/graphql` with `doc_id=27128499623469141`
  (`PolarisPostRootQuery`) and the page's CSRF and LSD tokens, reads
  `xdt_api__v1__media__shortcode__web_info.items` (`video_versions`,
  `carousel_media`, captions, and DASH), and still accepts legacy
  `xdt_shortcode_media` responses. Share links resolve through their redirect to
  the canonical post, and failures fall back to public page/embed HTML parsing.

Private or login-protected content is not supported. The app sets no
Content-Security-Policy on pages or module workers, so `Function` evaluation
used by the player solvers works. If a future CSP blocks it, the resolver
catches the error, keeps direct stream URLs, and drops formats that need a
signature or `n` transform. The media proxy control response is served as
sandboxed `text/plain` and does not restrict the Worker script itself.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
