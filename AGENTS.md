# Yohaku — Agent Rules

Yohaku is a centralized web app of file tools (image, PDF, and Office
documents to PDF today; more tools later). One TanStack Start app deployed to Cloudflare
Workers. Image and document work runs in the browser in Effect v4; server work,
when a tool needs it, also runs in Effect v4. UI is shadcn on Base UI, styled
after Material Design 3.

Read [.agents/CONTEXT.md](.agents/CONTEXT.md) for architecture decisions,
[.agents/ARCHITECTURE.md](.agents/ARCHITECTURE.md) for the enforced review
contract, and [.agents/GIT.md](.agents/GIT.md) for commit conventions. Use the
matching workflow in `.agents/skills/` when building server features, web
features, reviewing architecture, or verifying changes.

## Architecture invariants

These are non-negotiable. `pnpm arch:check` enforces the machine-checkable
ones and is part of `pnpm check`.

1. **Thin routes.** A file in `apps/web/src/routes/` imports `createFileRoute` and one
   feature page. Schemas, infrastructure, codecs, and feature internals belong
   below the route.
2. **Effect owns domain work.** `apps/web/src/features/<feature>/process.ts` exposes
   `runEffect`. Dependencies, async work, and typed failures stay in the Effect
   channel. Do not construct or throw a plain `Error` in `apps/web/src/`; use
   `Schema.TaggedError` from `apps/web/src/infrastructure/errors/`.
3. **Effect Schema is the contract.** Request/response options, limits, and
   form schemas live in `apps/web/src/libs/schemas/` and derive their types from
   `Schema`. Do not add `interface` contracts there. Parse at the form,
   process, or server boundary.
4. **Query, Form, Zustand.** TanStack Query owns request state and mutations;
   TanStack Form owns editable options with
   `Schema.toStandardSchemaV1(sharedSchema)`; Zustand owns only selected
   files, result object URLs, and UI selection. Never duplicate Query state in
   Zustand.
5. **Views do not do domain work.** Components must not import codecs,
   infrastructure services, `runEffect`, or call `fetch`. Call a feature
   process or hook through Query. Do not `await` in a form submit; use
   `mutation.mutate(...)`. Browser-only pickers live in a hook, not a view.
6. **Effects are external synchronization only.** Data fetching belongs in
   `useQuery`. Every allowed `useEffect` must have the exact marker
   `// architecture: external synchronization` immediately above it.
7. **Server functions only.** Backend work is `createServerFn` in
   `apps/web/src/apis/<name>.ts` plus an Effect handler in `<name>.server.ts`. Do not add
   `apps/web/src/routes/api/**`. Streaming media proxy handlers are the documented
   exception.
8. **Data-oriented hot paths.** Keep bytes and pixels in flat typed arrays,
   avoid per-pixel objects, copy once at a library boundary, and keep heavy
   codecs in workers. Measure with `pnpm bench` before changing a hot path.

## Effect source

The Effect source is cloned at `repos/effect` (shallow clone of
`Effect-TS/effect`, `main`; gitignored, not committed). When unsure about an Effect v4 API, read it there
instead of guessing: `repos/effect/LLMS.md`, `repos/effect/ai-docs/`, and the
package sources under `repos/effect/packages/`. Create or refresh it
with `pnpm repos:sync` (`.agents/setup` runs it). Never edit files under `repos/`.

## Commands

- `pnpm dev` — dev server (port 3000)
- `pnpm dev:cloudflare` — dev server inside workerd with Alchemy bindings
- `pnpm build` — production build (`apps/web/dist/`)
- `pnpm run deploy` — `alchemy deploy` to Cloudflare Workers
- `pnpm run destroy` — remove the deployed stack
- `pnpm check` — format check + lint + typecheck + architecture gate
- `pnpm arch:check` — architecture invariants and review warnings
- `pnpm test:run` — run tests once (vitest)
- `pnpm bench` — run all Node codec, core, and tool benchmarks
- `pnpm bench:browser` — run all browser benchmarks in Chromium
- `pnpm wasm:build` — rebuild the Blood WASM packages
- `pnpm wasm:test` — run the Blood package tests
- `pnpm moon projects` — list the root, web, and Blood Moon projects
- `pnpm moon run <project>:<task>` — run a Moon task (for example `web:build`, `blood-qr:test`, or `yohaku:check`)
- `pnpm exec moon ci` — run affected CI tasks through Moon
- `pnpm packages:build` — build npm-ready Blood core package directories
- `pnpm packages:pack` — build and pack Blood core tarballs
- `pnpm packages:publish` — publish Blood core packages to npm
- `pnpm fuzz:wasm` — run differential parity fuzzing against the old Rust Wasm artifacts
- `pnpm lint:fix` / `pnpm format` — auto-fix lint / format
- Single test: `pnpm test:run tests/infrastructure/services/image-processor.test.ts`
- Pre-commit (husky): `pnpm check && pnpm test:run` (`check` includes `arch:check`)

## Toolchain

- **Package manager**: pnpm 12 (`pnpm install`). No npm, yarn, or Bun commands.
- **TypeScript**: TS Go (TypeScript 7) with the Effect language service via
  `@effect/tsgo`. `pnpm typecheck` runs `effect-tsgo tsc`.
- **Linter**: oxlint (`.oxlintrc.json`), extending the `@effect/tsgo` preset.
- **Formatter**: oxfmt (`.oxfmtrc.json`, no semicolons).
- **Blank-line rule**: `@stylistic/eslint-plugin` runs inside oxlint as a JS
  plugin (`stylistic/padding-line-between-statements`): blank lines around
  block-like statements, after variable declarations, and before `return`. It
  does not run through ESLint, because typescript-eslint does not support TS 7.
- **Test**: vitest + `@effect/vitest` (`apps/web/tests/**/*.test.ts`)
- If oxlint crashes with SIGABRT (JS plugin host needs virtual memory), run
  `sudo sysctl vm.overcommit_memory=1`. `.agents/setup` and `.agents/resume` do
  this already.

## Folder Contract

```
apps/web/                         Yohaku web app (pnpm workspace and Moon project `web`)
apps/web/alchemy.run.ts            Cloudflare stack: the Website resource and stack outputs
apps/web/src/routes/               TanStack file routes (thin, pages only)
apps/web/src/features/<feature>/   Feature modules: components/, process.ts or api.ts, store.ts (Zustand)
apps/web/src/components/ui/        shadcn primitives on Base UI, M3-themed
apps/web/src/apis/                 createServerFn wrappers (`<name>.ts`) + Effect handlers (`<name>.server.ts`), only for tools that need a server
apps/web/src/infrastructure/       Effect services, errors, runtime, config
apps/web/src/libs/schemas/         Effect Schemas shared by client and server (the contract)
apps/web/src/libs/utils/           Client and shared helpers
apps/web/src/libs/stores/          Cross-feature Zustand stores
apps/web/src/styles.css            M3 tokens (--md-*) mapped onto shadcn tokens
apps/web/tests/                    Mirrors apps/web/src/ paths; apps/web/tests/support/ holds shared fixtures
apps/web/verification/             Spock models, coverage, and implementation contracts
apps/web/public/                   Static assets and share images
apps/web/scripts/                  App-only scripts (SEO assets, browser benchmarks)
packages/                 Blood WASM workspace packages (generated packages go under apps/web/src/libs/wasm/)
scripts/                  Shared root scripts (WASM build/test, packaging, architecture, fuzz, repos)
repos/                    Vendored upstream source (read-only)
```

## TypeScript

- Strict mode. Path alias `@/*` → `./apps/web/src/*`.
- Use `import type` / inline `type` for type-only imports.

## Naming

- Components: `PascalCase`. Hooks and stores: `useXxx`.
- Handlers: `handleVerbNoun` (`handleConvertImage`). Schemas: `XxxSchema`.
- Non-component files: `kebab-case.ts`. Errors: `XxxError`.

## Effect-TS Pattern

Installed version is effect 4.2.1. Use `Context.Service` (not `ServiceMap`) and
`Schema.TaggedError` (not `TaggedErrorClass`, which this version lacks).

```ts
import { Context, Effect, Layer } from "effect"

export class MyService extends Context.Service<
  MyService,
  { readonly run: (input: string) => Effect.Effect<string, MyError> }
>()("MyService") {
  static readonly layer = Layer.succeed(this, { run: (input) => Effect.succeed(input) })
}
```

- Register layers in `apps/web/src/infrastructure/services/index.ts`.
- Run effects through `runEffect()` from `apps/web/src/infrastructure/runtime`, on the
  client and on the server.
- Pure rules stay plain functions; use Effect for dependencies, async work, and
  typed failures.
- Name effectful functions with `Effect.fn("Feature.action")` so traces and
  stack frames show which operation failed.
- Service methods return `Effect.Effect<A, E>` with no requirements and no
  `Scope`. Dependencies and resources belong in the layer or in a scoped
  method that owns their lifetime.
- Provide layers only at the runtime edge. Do not call `Effect.provide` inside
  feature code.

## Error Handling

- Define domain errors in `apps/web/src/infrastructure/errors/` with `Schema.TaggedError`.
- Never construct or throw a plain `Error` in `apps/web/src/`. Return tagged errors in
  the Effect failure channel (`yield* new XxxError(...)`); map library and codec
  exceptions once, at the `Effect.tryPromise` boundary.
- Every domain error has an optional `cause` (`Schema.Defect()`). Pass the
  library exception when mapping it so diagnostics keep the original failure
  while `message` stays user-facing.
- Map tagged errors once, at the boundary that turns them into a response (a
  server handler) or a message (a feature mutation).
- UI: show errors inline next to the action; never lose the user's selected file.

## Image processing

- Cloudflare Workers Free allows 10 ms of CPU per request, so no server-side
  encoder can run there. Images are decoded and encoded in the browser behind
  the `ImageProcessor` service: `@jsquash` WebAssembly for PNG, JPEG, WebP and
  AVIF, `packages/gif-core` (Blood/WASM) for GIF encoding and decoding,
  `wasm-webp` for animated WebP, and `packages/tiff-core` (Blood/WASM) for
  TIFF encoding and decoding. `gifenc` and `gifuct-js` remain test oracles only.
- Supported formats are PNG, JPEG, WebP, AVIF, GIF and TIFF. Animated GIFs and
  WebPs keep their frames when the output is GIF or WebP; still outputs use the
  first frame. PNG and TIFF are lossless; quality drives JPEG, WebP, AVIF
  and the GIF palette size.
- HEIC/HEIF is input-only and decoded in the image worker by the MIT
  `@stacksjs/ts-heic` decoder, with MIT `heif-js` as the fallback for wider
  profiles. Keeping the original format exports JPEG. Previews use the embedded
  thumbnail when present, and resize dimensions come from container metadata;
  neither path decodes the full image.
- Import codecs lazily (`await import("@jsquash/webp/encode")`) so each format
  loads only when used, and warm the selected encoder with
  `preloadImageCodec()` before the user submits. Keep `optimizeDeps.exclude`
  for the codec packages in `apps/web/vite.config.ts`.
- Codec helpers live in `apps/web/src/libs/utils/image-codec/` (detect, decode, encode,
  preload); `ImageProcessor` only orchestrates detect → decode → encode.
- Background removal is non-AI. The only matte is
  `packages/background-removal-core` (Blood/WASM): it samples the dominant border
  colour, grows a border-connected mask within a tight colour tolerance, extends
  it along the background colour ray for neutral shadows, feathers it with a
  one-pixel box blur, and de-spills edge pixels. `background-removal-wasm.ts`
  loads the 19 KB module; `background-removal-solid.ts` only decodes the image
  and encodes the result. `background-removal-worker.ts` keeps the Blood path off
  the main thread. It targets uniform studio backgrounds; no model or JS matte
  fallback exists.
- Image to SVG is an output option in the existing image converter, not a
  separate tool. It uses `packages/vectorizer-core` (Blood/WASM) on a
  canvas-decoded image capped at `MAX_VECTOR_SIDE` (1024 px); presets are high,
  balanced, and line. The earlier `vtracer` experiment was evaluated but
  reverted because its photographic output was too posterized.
- QR and barcode generation and scanning use `packages/qr-core` and
  `packages/barcode-core` (Blood/WASM). `qrcode`, `jsqr`, `bwip-js`, and
  `@zxing/library` remain test oracles only.
- Image to PDF uses `packages/image-pdf-core` (Blood/WASM): PNG is decoded with
  Blood's `image` package and Flate-compressed with `std.compress.deflate`, JPEG
  stays DCT-encoded, and page geometry supports `fit` and A4. The browser path
  does not call pdf-lib; pdf-lib is only a test dependency for loading generated
  PDFs.
- All three paths cap input at `MAX_IMAGE_PIXELS` (50 MP) where applicable and
  process in memory; never upload the source image. Keep the WASM packages
  lazy-loaded.
- Files are processed in memory and never uploaded or stored.
- Node cannot fetch the codecs' `file://` wasm. Tests call
  `initImageCodecs()` from `apps/web/tests/support/image-codecs.ts` before using the
  processor.

## PDF processing

- PDF merge and split run qpdf as WebAssembly in the browser behind
  `PdfProcessor`; pass `File`/`Blob` inputs because qpdf detaches raw byte views.
- PDF compression re-encodes embedded RGB and grayscale image XObjects as JPEG
  at the selected quality in a worker, preserving text, vectors, and masks, then
  runs the qpdf lossless pass. Quality 100 keeps images untouched. Unsupported
  or larger re-encodes are skipped, and encrypted PDFs stay on the lossless path
  so their protection and permissions remain intact. `packages/pdf-image-core`
  (Blood/WASM) inflates FlateDecode streams, undoes TIFF/PNG predictors, and
  expands grayscale, RGB, and indexed palettes into RGBA before JPEG encoding.
- PDF to image renders selected pages (empty means all; ranges like `1-3, 5`)
  with pdf.js at 72/150/300 DPI. PNG and JPEG use the browser's native canvas
  encoder; WebP/AVIF/GIF/TIFF encode through a bounded `ImageProcessor` worker
  pool with pipelined rendering.
- Image to PDF is assembled by `packages/image-pdf-core`. PNG is decoded and
  Flate-compressed; upright JPEG stays byte-for-byte DCT-encoded; rotated JPEGs
  and other formats are normalized first.
- Page numbers and text/logo watermarks are added with pdf-lib in a module
  worker; page ranges reuse `parsePageSelection`. Encrypted PDFs are rejected
  and the UI says to unlock them first. Annotations rewrite the PDF, so existing
  digital signatures may be invalidated.
- dnd-kit orders PDF pages and image-to-PDF cards. OS file drops stay on native
  `drop` events because dnd-kit only tracks in-app drags.

## Document processing

- Excel→PDF lives in `packages/xlsx-pdf-core` (Blood `zip` + `xml`) and is
  called from the browser through the generated package in
  `apps/web/src/libs/wasm/xlsx-pdf-core/`.
- CSV/JSON conversion, CSV/Excel conversion, and PDF→Excel workbooks use
  `packages/tabular-core` (Blood `zip` + `xml`) through
  `apps/web/src/libs/wasm/tabular-core/`. Legacy `.xls` input still falls back to
  SheetJS.
- Word→Markdown extracts headings, emphasis, lists, and tables through
  `packages/document-core` (Blood `zip` + `xml`), using the flat XML DOM arena
  shared with `word-pdf-core`. Markdown→DOCX/PDF still uses the JS `docx`
  builder and the Word PDF worker.
- Keep the core data-oriented: one UTF-8 text arena and flat `Span` records per
  sheet, flat `u16` widths, and separate contiguous width/x-offset arrays.
  Avoid nested per-cell allocations in hot loops.
- `wasm.blood` is the public WASM boundary only. Parsing, layout, rendering,
  limits, and errors live in their own modules.
- Word→PDF lives in `packages/word-pdf-core` (Blood `zip` + `xml` + `image`)
  and renders OOXML defaults, multiple document sections with their own page
  sizes, margins, headers, and footers, styles, rich runs, collapsed
  paragraph spacing, justified text, custom tab stops, auto/exact/at-least
  line spacing, lists with level indents and overrides, tables with cell fills, borders,
  horizontal and vertical merges, cell images, nested tables, table-style
  borders and bands, inline PNG/JPEG images, DrawingML and VML text boxes,
  floating-object wrap, equal-width columns, header/footer tables, page-bottom
  footnotes, endnotes, page breaks, and `PAGE`/`NUMPAGES` fields.
  Layout uses Carlito/Liberation metrics for Calibri, Arial, Times New Roman,
  and Courier New; embedded TrueType DOCX fonts are deobfuscated and embedded
  in full. Non-embedded fonts use standard PDF Type1 families scaled to the
  layout width. Charts, SmartArt, math, comments, embedded OLE objects,
  unequal columns, complex VML shapes, wrap polygons, and complex
  script shaping are not rendered; continuous section breaks start a new page,
  long footnotes do not split across pages, endnotes render after the body,
  and tracked changes render final-state insertions and skip deletions.
- GIF encoding and decoding live in `packages/gif-core` (Blood): a streaming
  GIF89a encoder with Wu quantization, frame diffing, and reused allocations,
  a static-image encoder, and a streaming decoder with LZW, disposal modes,
  transparency, local palettes, and interlacing.
- Rebuild with `pnpm wasm:build` and test with `pnpm wasm:test`; commit the
  generated package so the app build does not need Blood. CI runs the Blood
  package tests.
- Excel→PDF is a table export: no formulas, charts, or full Unicode; merged
  cell ranges render the top-left value across the combined columns. Standard
  Helvetica uses WinAnsi encoding.
- PowerPoint→PDF lives in `packages/pptx-pdf-core` (Blood `zip` + `xml` +
  `image`) and renders PPTX slides in a worker through
  `apps/web/src/libs/wasm/pptx-pdf-core/`. It covers slide size and order, backgrounds,
  preset shapes, solid/gradient fills, images with crop and alpha, tables, and
  styled text. Charts, SmartArt, animations, and legacy `.ppt` files are
  rejected or skipped. Keep the parsed deck flat: shape, paragraph, and run
  records with one text arena.
- Markdown→DOCX parses common Markdown blocks into Word paragraphs and tables;
  Markdown→PDF reuses that DOCX representation and the existing Word-to-PDF
  worker. DOCX→Markdown extracts text, heading styles, lists, and simple tables
  from the OOXML body. PDF→Markdown reuses PDF.js text rows and labels page
  breaks; PDF→Word and PDF→Excel use the same OCR path for scanned pages.
  Pages without selectable text can be recognized with OCR in a worker.
  OCR renders pages at up to 150 DPI, 1024 px per side, and 16 MP, and is capped
  at 300 scanned pages per file. Its engine data loads only when a scanned page needs OCR; the PDF
  remains in the browser. These are text
  conversions, not layout-preserving exports, and legacy `.doc` files are not
  supported.

## Data-oriented design

- Model image and byte data as flat typed arrays (`Uint8Array`,
  `Uint8ClampedArray`, `ImageData`), not objects per pixel.
- Keep hot loops over contiguous buffers and allocation-free; hoist lengths and
  copy a whole buffer with `set` when the shape allows it (a full-canvas GIF
  frame is one `set`, not a per-pixel walk).
- Pass buffers by reference and copy once at a boundary that requires it.
  Normalize `byteOffset`/`byteLength` before handing a view to a library that
  reads the backing buffer.
- Keep configuration as plain records and pure functions; services carry
  dependencies and typed failures only.

## Performance

- Measure before changing a hot path: `pnpm bench` runs `apps/web/tests/**/*.bench.ts`.
- Keep server work inside the Workers free CPU budget; codecs and heavy loops
  stay in the browser.
- Codec settings are a contract: AVIF uses `speed: 9` (~9x faster than the
  default 6 for about 2% larger output), WebP uses `method: 2` (~2x faster than
  the default 4), and JPEG uses `progressive: false` (~2x faster for ~1% larger
  files). Record the tradeoff when changing one.

## Server functions

Only add a server step when the work fits Workers' CPU budget. Image tools do
not have one.

- The backend is `createServerFn` in `apps/web/src/apis/<name>.ts`. No hand-written
  `apps/web/src/routes/api/**` endpoints.
- Server fns validate that input is `FormData`, call a handler from
  `<name>.server.ts`, and `throw` the `Response` on non-2xx so the client sees an
  error. Success returns the binary `Response` (`Content-Disposition`,
  `X-Original-Bytes`, `X-Result-Bytes`).
- `.server.ts` handlers decode fields with Effect Schema from `apps/web/src/libs/schemas/`,
  run through `runEffect()`, and map tagged errors to statuses (400/413/415/422)
  with a JSON `ApiErrorSchema` body. Keep Node-only imports out of `<name>.ts`.

## UI

- shadcn components on Base UI live in `apps/web/src/components/ui/`. Add more with
  `pnpm dlx shadcn@latest add <name>`, then replace the `cn` import with
  `@/libs/utils/cn` and restyle to M3 (pill buttons, 12/28px radii, state layers).
- Colors come from `--md-*` tokens in `apps/web/src/styles.css`. Never hard-code a palette.
- Async work uses TanStack Query (`useMutation`/`useQuery`) even when it runs
  locally; forms use TanStack Form with `Schema.toStandardSchemaV1(...)` from the
  shared Effect Schema.
- Data fetching belongs in `useQuery`, not `useEffect`. The only allowed effects
  are external synchronization and must carry
  `// architecture: external synchronization` immediately above them.
- Do not `await` inside a form submit or button handler. Use
  `mutation.mutate(...)`; keep multi-step async orchestration in a hook or
  process. Browser-only pickers are the documented exception.
- Zustand (`store.ts`, one per feature) holds client-only state such as the
  selected file and result object URLs, not request status or form values.
- Route components stay thin and delegate to `apps/web/src/features/`.
- Make motion express what the control or tool does. For new or changed animations, follow the [Yohaku motion standard](.agents/ARCHITECTURE.md#motion-and-pictograms).
- Ship each new public tool with its registry entry, pictogram, and themed
  share preview. Follow the [new tool checklist](.agents/ARCHITECTURE.md#when-adding-a-tool).
- For user-facing copy and documentation, follow
  [editing-prose](.agents/skills/editing-prose/SKILL.md) before finishing.

## Validation

- Effect Schema defines the contract in `apps/web/src/libs/schemas/`. Parse at the
  boundary where data enters: a form submit, or a server handler.

## Deployment

- Infrastructure is Alchemy (`apps/web/alchemy.run.ts`): `Cloudflare.Website.Vite` builds
  the app with Alchemy's Cloudflare Vite plugin and deploys the Worker plus
  static assets. Do not add a Wrangler config or `@cloudflare/vite-plugin`.
- Credentials come from an Alchemy profile (`alchemy profile edit --add
  Cloudflare`) or `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID`.
- The Worker serves `yohaku.ryuko.my.id`; Alchemy owns the DNS record and edge
  certificate, so the zone must be in the same Cloudflare account.
- `apps/web/src/start.ts` holds global request middleware. Document requests are rate
  limited per IP with the `RATE_LIMIT` binding (60 per 60 s) declared in
  `apps/web/alchemy.run.ts`; static assets bypass the Worker and are not counted.
- `pnpm run deploy` targets the `prod` stage; `pnpm run destroy` removes it.
- Pushes to `main` deploy through `.github/workflows/ci.yml` after the check job
  passes. It reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from
  repository secrets; keep the workflow's action versions current.

## Testing

- Vitest, node environment. Use `@effect/vitest` (`it.effect`) for Effect code.
- Test through public behavior (services, feature entry points), not internals.

## Git

- Husky pre-commit runs the check and test gates. Do not skip hooks.
