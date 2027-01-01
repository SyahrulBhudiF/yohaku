# Project context

Read this with the root `AGENTS.md` and the enforced
[`.agents/ARCHITECTURE.md`](ARCHITECTURE.md) checklist before making
architectural changes. `pnpm arch:check` is part of `pnpm check`.

## What

Yohaku is a single TanStack Start app that hosts small file utilities. It
converts and compresses images, removes uniform backgrounds, traces images to
SVG, handles PDF pages, signatures, page numbers, watermarks, and interactive
form filling and flattening, converts
between PDF, images, Word, Excel, and PowerPoint, extracts audio from local
media files to MP3, converts Markdown and DOCX/PDF documents to and from
Markdown, and downloads public Instagram or Facebook videos.

## Architecture decisions

1. **Keep routes thin.** Route files render feature modules from
   `apps/web/src/features/`. Page behavior belongs in the feature.
2. **One tool, one slice.** A tool has a page route in `apps/web/src/routes/<tool>/`,
   schemas in `apps/web/src/libs/schemas/`, a feature folder, and a registry entry tagged
   `category: "image" | "pdf" | "document" | "media"`. The home page renders
   one section per category.
   A tool that needs a server adds a `createServerFn` in `apps/web/src/apis/<tool>.ts`
   with its Effect handler in `<tool>.server.ts`.
3. **Use Effect where it earns its keep.** Processing sits behind
   `Context.Service` classes (`ImageProcessor`, `PdfProcessor`). Typed failures
   are `Schema.TaggedError`s mapped once at the boundary that presents them.
4. **Schemas define the contract.** Request options, error bodies, limits, and
   format maps live in `apps/web/src/libs/schemas/` and are used by both client and server.
5. **Nothing is stored.** Uploaded files are read into memory, processed, and
   turned into a download URL. Public media URLs are streamed through the
   same-origin Worker proxy and are not stored. Enforce `MAX_IMAGE_BYTES` and
   the PDF limits in `apps/web/src/libs/schemas/pdf.ts`; the local media-to-MP3 tool
   caps its input in `apps/web/src/libs/schemas/video.ts`.
6. **Process in the browser.** Cloudflare Workers Free allows 10 ms of CPU per
   request, so no native or WASM encoder can run on the server. Image work uses
   `@jsquash` codecs in the browser behind `ImageProcessor`; PDF merge/split and
   lossless compression use `@mssio/qpdf-wasm` behind `PdfProcessor`. PDF
   compression re-encodes embedded RGB and grayscale image XObjects as JPEG at
   the chosen quality in a module worker, then runs qpdf; encrypted PDFs stay on
   the lossless path. pdf.js renders pages
   for PDF to image, and the `image-pdf-core` Blood/WASM package writes image-only
   PDFs. PDF to image uses the native canvas encoder for PNG/JPEG and a bounded worker
   pool for the other formats. Page numbers and text/logo watermarks use pdf-lib
   in a module worker and reject encrypted PDFs. PDF→Markdown extracts selectable
   text with PDF.js, and PDF→Word, PDF→Excel, and PDF→Markdown recognize scanned
   pages with OCR in a worker; engine
   files load only when needed and the source PDF stays local. Excel to PDF uses the
   `xlsx-pdf-core` Blood/WASM package (`zip` + `xml`) that reads rows into a flat
   span arena and writes compressed PDF tables, rendering merged cell ranges
   with the top-left value across the combined columns. Word to PDF uses the
   `word-pdf-core` Blood/WASM package to render DOCX sections with their own
   page setup and headers/footers, equal-width columns, styles, rich runs,
   justified text, tab stops (including bar tabs), lists, table styles, merged and nested tables,
   inline and anchored images with square wrap, text boxes, page-bottom
   footnotes, endnotes, and page numbers into PDF. PowerPoint to PDF uses the `pptx-pdf-core` Blood/WASM
   package to read the OOXML package and write one PDF page per slide, with flat
   shape/paragraph/run records and one text arena. Background removal uses a border-colour matte in a module worker,
   backed by the `background-removal-core` Blood/WASM package, with no model or JS
   fallback. Image to SVG is an output option in the image converter and uses
   `imagetracerjs`; the earlier VTracer experiment was reverted for photographic
   quality. Local and public-media audio conversion use Mediabunny for demuxing
   and browser-native decoding, with the LAME WASM encoder in a worker. Public
   Instagram and Facebook metadata is resolved by the `social-media-core`
   Blood/WASM parsers behind a browser fetch bridge (Facebook page/embed,
   PolarisPostRootQuery GraphQL plus HTML fallback). A same-origin Worker proxy
   forwards only allowlisted platform and CDN hosts, strips credentials,
   validates redirects, rate-limits requests, and streams downloads without
   storing media. Private or
   login-protected content is not supported.
7. **Shared UI boundary.** Primitives under `apps/web/src/components/ui/` wrap Base UI and
   follow Material Design 3. Feature UI lives under `apps/web/src/features/`.
8. **Query, Form, Zustand.** TanStack Query owns request state and mutations,
   TanStack Form owns editable options, and Zustand holds only selected files,
   result object URLs, and UI selection. Do not mirror Query state in Zustand.
   Revoke object URLs when a file is replaced or removed. Data fetching belongs
   in `useQuery`; an allowed `useEffect` is external synchronization only and
   carries the `architecture: external synchronization` marker.
9. **Six image formats.** PNG, JPEG, WebP and AVIF use `@jsquash`; GIF uses the
   Blood `packages/gif-core` encoder and decoder; animated WebP uses
   `wasm-webp`; TIFF uses the Blood `packages/tiff-core` codec.
   `gifenc`/`gifuct-js` are test oracles only.
   Animated GIFs and WebPs keep their frames when converting to GIF or WebP;
   still formats use the first frame. PNG and TIFF are lossless. HEIC/HEIF is
   input-only, decoded in the worker by MIT `@stacksjs/ts-heic` with MIT
   `heif-js` as the wider-profile fallback. Previews use the embedded thumbnail
   and resize dimensions come from metadata, avoiding full-image decodes.
10. **Tooling is TS Go.** `@effect/tsgo` provides the Effect diagnostics and an
    oxlint preset. Do not add ESLint or typescript-eslint.
11. **Cloudflare is deployed with Alchemy.** `apps/web/alchemy.run.ts` declares
    `Cloudflare.Website.Vite`, which runs the Vite build with Alchemy's
    Cloudflare plugin and deploys the Worker plus static assets. No Wrangler
    config and no `@cloudflare/vite-plugin`.
12. **Static work stays under the free CPU budget.** Server rendering of a page
    costs a few milliseconds; keep server work small and keep encoders in the
    browser.
13. **Data-oriented hot paths.** Pixels and bytes are flat typed arrays, hot
    loops avoid per-pixel allocations, and a buffer is copied once at the
    boundary that needs it. The solid-background matte keeps alpha in a flat
    plane and feathers it with a one-pixel box blur; image-to-SVG works on one
    decoded `ImageData` buffer. `pnpm bench` measures the codecs; AVIF encodes
    at `speed: 9` (default 6 is ~9x slower), WebP at `method: 2` (default 4 is
    ~2x slower), and JPEG with `progressive: false` (~2x faster, ~1% larger).
14. **Tagged errors only.** No plain `Error` in `apps/web/src/`; codec and PDF
    exceptions are mapped to tagged errors at the `Effect.tryPromise` boundary.
15. **PDF pages and image cards are sortable grids.** dnd-kit reorders page
    thumbnails and image-to-PDF cards; qpdf receives page runs in that order.
    qpdf detaches a raw `Uint8Array` it is given, so pass `File`/`Blob` inputs.
    Merge uses `--empty --pages` and split uses qpdf's page selection; bookmarks
    and forms are not preserved. Image to PDF embeds PNG and upright JPEG bytes
    as-is, and normalizes rotated JPEGs and other formats through
    `ImageProcessor` before `image-pdf-core` writes the pages.
16. **WASM cores are narrow and committed.** Excel to PDF keeps parsing and
    PDF writing in `packages/xlsx-pdf-core`; Word to PDF keeps its parser and
    PDF writer in `packages/word-pdf-core`; PowerPoint to PDF keeps package
    parsing, layout, and PDF writing in the Blood `packages/pptx-pdf-core`; background removal keeps its Blood matte
    in `packages/background-removal-core`; image-to-PDF keeps its Blood writer
    in `packages/image-pdf-core`; public media metadata resolution lives in the
    `packages/social-media-core` Blood package; GIF encoding and decoding live
    in `packages/gif-core`; CSV/JSON/XLSX table conversion lives in
    `packages/tabular-core`; PDF image stream decoding lives in
    `packages/pdf-image-core`; image tracing lives in
    `packages/vectorizer-core`; QR code generation/scanning lives in
    `packages/qr-core`; Code 128/EAN-13/UPC-A generation/scanning lives in
    `packages/barcode-core`; TIFF encoding and decoding live in
    `packages/tiff-core`; Word→Markdown extraction lives in
    `packages/document-core`. Generated packages under `apps/web/src/libs/wasm/` are
    committed so the app build does not need Blood. CI runs the Blood package
    tests. Run `pnpm wasm:build` after changing any core source and
    `pnpm wasm:test` for the native tests. `scripts/blood-packages.mjs` packages
    the generated wrappers as scoped npm libraries with Node entries; publishing
    uses the same repository, not a separate one. Moonrepo orchestrates the
    root `yohaku` project and the `blood-*` workspace projects under `packages/`;
    each Blood project has `build`, `test`, and `pack` tasks.
