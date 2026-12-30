# Yohaku

Yohaku is a browser-based toolkit for working with images, PDFs, documents, and media. Local files are processed in your browser and are never stored. Public video links use an allowlisted, same-origin streaming proxy; media is not stored by Yohaku.

**Try it:** [yohaku.ryuko.my.id](https://yohaku.ryuko.my.id)

## Tools

- **Images:** convert and compress PNG, JPEG, WebP, AVIF, GIF, and TIFF, and open HEIC/HEIF photos (exported as JPEG when keeping the original format); preserve animation when converting animated GIF/WebP to GIF or WebP; remove solid studio backgrounds; trace images to SVG.
- **PDF:** merge, split, reorganize, protect, and sign PDFs; render pages to images; convert PDF text to Word or Excel; and create PDFs from images.
- **Documents:** convert Word documents and Excel worksheets to PDF.
- **Media:** download public YouTube videos, Instagram Reels, and Facebook videos, extract their audio as MP3, or convert a local video/audio file to MP3.

Local files are processed in your browser and are not uploaded or stored. Public video downloads are streamed through a same-origin Cloudflare Worker proxy restricted to YouTube, Instagram, Facebook, and their media CDNs; the Worker does not save media. Private or login-protected posts are not supported. CPU-intensive processing stays client-side to fit Workers runtime limits. Background removal targets uniform backgrounds and is not an AI subject-segmentation tool. Excel export focuses on table data; it does not preserve formulas, charts, or merged cells.

### Batch processing

Use the same settings across several files and download the successful outputs as a ZIP. The shared batch picker accepts 2 to 100 files, up to 500 MB total, and runs up to two Effect jobs at once. Each tool's per-file limits still apply. Some tools, such as Batch Image Compress, have their own limits. Tools that need a separate edit for each input, such as PDF signing and image cropping, still open one file at a time.

## Performance

Median timings from `pnpm bench` in this orb: 2 vCPU Intel Xeon (2.60 GHz), Node.js 26.15. Benchmark files run one at a time so timings do not compete for the two CPUs. These are Node codec and core benchmarks; real devices and files will vary. Raw results are written to `.amp/in/bench-*.json`. Browser results follow the Node tables.

### Images and PDF

| Operation             | Fixture                                      |         Median |
| --------------------- | -------------------------------------------- | -------------: |
| Image encode          | 1200 × 800 PNG → WebP, quality 80            |         126 ms |
| Image encode          | 1200 × 800 PNG → JPEG, quality 80            |         237 ms |
| Image encode          | 1200 × 800 PNG → AVIF, quality 80            |         241 ms |
| Image encode          | 1200 × 800 PNG → GIF, quality 80             |          37 ms |
| Image encode          | 1200 × 800 PNG → TIFF, quality 80            |          26 ms |
| HEIC decode           | `sample.heic` via `ts-heic`                  |         3.0 ms |
| HEIC decode           | `sample.heic` via `heif-js`                  |         1.7 ms |
| Images to PDF         | 10 × 1200 × 800 PNG → one PDF                |         236 ms |
| Images to PDF         | 10 × 1200 × 800 JPEG → one PDF (passthrough) |         8.9 ms |
| PDF page organization | Reorder 50 pages and rotate one              |        18.6 ms |
| PDF protection        | AES-256 protect / unlock 50 pages            | 21.6 / 22.9 ms |
| PDF compression       | Representative PDF, lossless qpdf            |        13.8 ms |

PDF image encoding baseline: encoding 50 A4 pages at 300 DPI takes 3.0 s for PNG (9.6 MB) and 26.9 s for JPEG (9.0 MB) through the WASM codec path. PDF to image uses the native canvas encoder for PNG and JPEG; WebP, AVIF, GIF, and TIFF use the WASM path.

### Documents

| Operation           | Fixture             |  Median |
| ------------------- | ------------------- | ------: |
| PDF text extraction | 10 pages            | 26.5 ms |
| PDF text extraction | 100 pages           |  198 ms |
| PDF to Word         | 10 pages → DOCX     | 30.3 ms |
| PDF to Word         | 100 pages → DOCX    |  249 ms |
| PDF to Excel        | 10 pages → XLSX     | 23.0 ms |
| PDF to Excel        | 100 pages → XLSX    |  214 ms |
| Word to PDF         | 10-page DOCX → PDF  |  5.5 ms |
| Word to PDF         | 100-page DOCX → PDF |  137 ms |

### SVG tracing

SVG tracing timings are median WASM calls on the same machine. The fixtures are generated inside `tests/libs/utils/vectorizer.bench.ts` and measure `vectorizer-core` without browser decoding or canvas work.

| Preset   | Fixture                          | Median |
| -------- | -------------------------------- | -----: |
| High     | 1024 × 1024 gradient/noise photo |  90 ms |
| Balanced | 1024 × 1024 gradient/noise photo |  54 ms |
| Line     | 1024 × 1024 gradient/noise photo |  24 ms |
| High     | 512 × 512 gradient/noise photo   |  31 ms |
| High     | 512 × 512 transparent graphic    |  12 ms |
| High     | 512 × 512 flat card              | 4.2 ms |

### Browser

Browser timings run in headless Chrome 159 in the same 2 vCPU orb through `pnpm bench:browser`. The script starts a temporary Vite dev server, exercises the browser worker and WASM paths, and writes `.amp/in/bench-browser.json`.

| Operation           | Fixture                                      |  Median |
| ------------------- | -------------------------------------------- | ------: |
| Image encode        | 1200 × 800 PNG → WebP, quality 80            |  124 ms |
| Image encode        | 1200 × 800 PNG → JPEG, quality 80            |  139 ms |
| Image encode        | 1200 × 800 PNG → AVIF, quality 80            |  209 ms |
| Image encode        | 1200 × 800 PNG → GIF, quality 80             |   70 ms |
| Image encode        | 1200 × 800 PNG → TIFF, quality 80            |   57 ms |
| Static GIF encode   | 1200 × 800 RGBA → GIF                        | 13.6 ms |
| Images to PDF       | 10 × 1200 × 800 PNG → one PDF                |  357 ms |
| Images to PDF       | 10 × 1200 × 800 JPEG → one PDF (passthrough) |  1.5 ms |
| SVG tracing         | High · 1024 × 1024 gradient/noise photo      |   96 ms |
| SVG tracing         | Balanced · 1024 × 1024 gradient/noise photo  |   60 ms |
| SVG tracing         | Line · 1024 × 1024 gradient/noise photo      |   23 ms |
| SVG tracing         | High · 512 × 512 gradient/noise photo        | 30.4 ms |
| SVG tracing         | High · 512 × 512 transparent graphic         | 10.6 ms |
| SVG tracing         | High · 512 × 512 flat card                   |  4.1 ms |
| Codes               | QR code SVG · 128-byte payload               |  0.6 ms |
| Codes               | Code 128 PNG · Yohaku-2026                   |  0.5 ms |
| PDF text extraction | 100 pages                                    |  241 ms |
| PDF compression     | Lossless qpdf · 100-page text PDF            |   35 ms |
| PDF compression     | Image recompression + qpdf · 1 embedded PNG  |  134 ms |

The Node benchmark fixtures live in `tests/**/*.bench.ts`. Run them with `pnpm bench`; results are written under `.amp/in/`. Browser benchmarks need `agent-browser` with Chromium installed; set `BROWSER_BENCH_URL` to reuse an existing dev server instead of starting Vite.

## Development

Requirements: Node.js 24 or newer, pnpm 12, and Blood 0.0.25 with Clang 16+ for rebuilding WebAssembly packages.

```sh
pnpm install
pnpm dev              # Local Vite development server
pnpm dev:cloudflare   # Development with Alchemy/Cloudflare bindings
pnpm check            # Formatting, lint, and type checks
pnpm test:run         # Unit tests
pnpm verify:models    # Spock models and expected counterexamples
pnpm build            # Production build
pnpm bench            # Run all Node codec and core benchmarks
pnpm bench:browser    # Run the browser codec and core benchmarks in Chromium
pnpm wasm:test        # Blood core tests
pnpm wasm:build       # Rebuild generated Blood WASM packages
```

Run one test file with `pnpm test:run tests/path/to/test.test.ts`. Read [AGENTS.md](AGENTS.md) and [.agents/CONTEXT.md](.agents/CONTEXT.md) before making architectural changes. Blood packages live under `packages/`; their generated browser packages are committed under `src/libs/wasm/` so the app build does not require the Blood toolchain.

[Formal model coverage](verification/coverage.md) lists the properties Spock checks for each tool. [Implementation contracts](verification/contracts.md) link to the Vitest tests that exercise real code.

## Architecture

Yohaku is a TanStack Start application deployed to Cloudflare Workers with Alchemy. Feature pages and UI live in `src/features/`; routes stay thin. Client-side processing is organized behind Effect services. Image codecs use WebAssembly where appropriate, PDF rendering uses pdf.js, spreadsheet, Word, PowerPoint, GIF, TIFF, SVG tracing, QR/barcode, Word→Markdown, CSV/JSON/XLSX, and PDF image decoding cores use Blood/WASM, image-to-PDF assembly and background removal use Blood/WASM cores, and media conversion uses Mediabunny with browser-native decoding and a LAME WASM MP3 encoder in a worker. Public YouTube, Instagram, and Facebook link resolution uses a Blood/WASM parser behind a browser fetch bridge; the Worker only validates and streams allowlisted upstream requests. UI components use Base UI with Material Design 3 styling.

## Deployment

GitHub Actions checks changes and deploys `main` after checks pass. Configure the repository's `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` Actions secrets for deployment. The token needs the Cloudflare permissions documented in [AGENTS.md](AGENTS.md); never commit credentials.

For a manual production deployment, authenticate Alchemy with `pnpm exec alchemy profile edit --add Cloudflare`, then run:

```sh
pnpm run deploy
```

`pnpm run destroy` removes the production stack and its managed resources; use it only when intentionally decommissioning the deployment.

## License

See the repository license file, if present, for terms governing Yohaku's source code. Third-party libraries and codecs retain their own licenses.
