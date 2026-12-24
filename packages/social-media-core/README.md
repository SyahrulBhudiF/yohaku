# social-media-core

Blood/WASM metadata parsers for public YouTube, Instagram, and Facebook video
links. The browser wrapper (`src/libs/wasm/social-media-core/social_media_core.js`)
runs the same-origin fetch bridge and hands the fetched player JSON or page HTML
to the Blood core, which extracts metadata and downloadable formats.

Facebook parses the server-rendered progressive MP4 URLs and page metadata;
YouTube parses the innertube player response; Instagram parses public page and
embed video URLs. Private or login-protected content is not supported.

Build the browser package with `pnpm wasm:build`; run the tests with
`pnpm wasm:test`. Building needs Blood 0.0.21, Clang 16+, and `wasm-ld`.
