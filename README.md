# Yohaku

Yohaku is a browser-based toolkit for working with images, PDFs, documents, and media. Local files are processed in your browser and are never stored. Public video links use an allowlisted, same-origin streaming proxy; media is not stored by Yohaku.

**Try it:** [yohaku.ryuko.my.id](https://yohaku.ryuko.my.id)

## Tools

- **Images:** convert and compress PNG, JPEG, WebP, AVIF, GIF, and TIFF, and open HEIC/HEIF photos (exported as JPEG when keeping the original format); preserve animation when converting animated GIF/WebP to GIF or WebP; remove solid studio backgrounds; trace images to SVG.
- **PDF:** merge, split, reorganize, protect, and sign PDFs; render pages to images; convert PDF text or scanned pages to Word, Excel, or Markdown with local OCR; and create PDFs from images.
- **Documents:** convert Word documents and Excel worksheets to PDF.
- **Media:** download public Instagram Reels and Facebook videos, extract their audio as MP3, or convert a local video/audio file to MP3.

Local files are processed in your browser and are not uploaded or stored. A Cloudflare Worker streams public videos from Instagram, Facebook, and their media CDNs without saving them. Private or login-protected posts are not supported. CPU-intensive processing stays client-side to fit Workers runtime limits. Background removal targets uniform backgrounds and is not an AI subject-segmentation tool. Excel export focuses on table data; it does not preserve formulas or charts, and merged cells render the top-left value across the combined columns.

### Batch processing

Use the same settings across several files and download the successful outputs as a ZIP. The shared batch picker accepts 2 to 100 files, up to 500 MB total, and runs up to two Effect jobs at once. Each tool's per-file limits still apply. Some tools, such as Batch Image Compress, have their own limits. Tools that need a separate edit for each input, such as PDF signing and image cropping, still open one file at a time.

## Blood libraries

The 14 Blood/WASM libraries that power Yohaku are also distributed as standalone **WebAssembly (WASM) libraries**, packaged as scoped npm packages under `@ryuko4w/*`. Each package contains the generated JavaScript bindings, TypeScript declarations, the `.wasm` binary, a Node.js entry, and its README.

Install a package with your package manager, replacing `qr-core` with any package below:

```sh
npm install @ryuko4w/blood-qr
pnpm add @ryuko4w/blood-qr
yarn add @ryuko4w/blood-qr
bun add @ryuko4w/blood-qr
vp add @ryuko4w/blood-qr
```

`vp` is the Vite+ CLI and delegates to the package manager detected in your project. You can also build and download the packages as **`.tgz` npm tarballs** with `pnpm packages:pack`, or publish them to npm with `pnpm packages:publish` or the manual **Packages** workflow. See [packages/README.md](packages/README.md) for the package table, usage examples, and publishing instructions. No separate repository is needed.

Packages: `@ryuko4w/blood-background-removal`, `@ryuko4w/blood-barcode`, `@ryuko4w/blood-document`, `@ryuko4w/blood-gif`, `@ryuko4w/blood-image-pdf`, `@ryuko4w/blood-pdf-image`, `@ryuko4w/blood-pptx-pdf`, `@ryuko4w/blood-qr`, `@ryuko4w/blood-social-media`, `@ryuko4w/blood-tabular`, `@ryuko4w/blood-tiff`, `@ryuko4w/blood-vectorizer`, `@ryuko4w/blood-word-pdf`, and `@ryuko4w/blood-xlsx-pdf`.

## Performance

Median timings from `pnpm bench` in this orb: 2 vCPU Intel Xeon (2.60 GHz), Node.js 26.15. Benchmark files run one at a time so timings do not compete for the two CPUs. Node numbers cover codecs, WASM cores, and feature processes; real devices and files will vary. Raw results are written to `.amp/in/bench-*.json`. Browser results follow the Node tables.

### Images and PDF (Node)

| Operation             | Fixture                                      |         Median |
| --------------------- | -------------------------------------------- | -------------: |
| Image encode          | 1200 × 800 PNG → WebP, quality 80            |         108 ms |
| Image encode          | 1200 × 800 PNG → JPEG, quality 80            |         205 ms |
| Image encode          | 1200 × 800 PNG → AVIF, quality 80            |         241 ms |
| Image encode          | 1200 × 800 PNG → GIF, quality 80             |        42.8 ms |
| Image encode          | 1200 × 800 PNG → TIFF, quality 80            |        27.9 ms |
| HEIC decode           | `sample.heic` via `ts-heic` / `heif-js`      |   2.9 / 1.8 ms |
| Image resize          | 2400 × 1600 bilinear → 1200 × 800            |        33.2 ms |
| Image downscale       | 2400 × 1600 area → 600 × 400                 |        20.9 ms |
| Image resize          | 1200 × 800 PNG → 600 × 400 WebP              |        55.4 ms |
| Image compress        | 1200 × 800 PNG, quality 80                   |         158 ms |
| Metadata cleaner      | JPEG comment segment / PNG tEXt chunk        |  0.63 / 2.7 ms |
| Favicon generator     | 1024 × 1024 PNG → 6 icons + ZIP              |        92.8 ms |
| Images to PDF         | 10 × 1200 × 800 PNG → one PDF                |         236 ms |
| Images to PDF         | 10 × 1200 × 800 JPEG → one PDF (passthrough) |         9.9 ms |
| PDF merge             | 75 pages from two PDFs                       |        10.4 ms |
| PDF split             | 50 pages into 10 chunks / 50 single pages    |   9.9 / 9.4 ms |
| PDF extract           | 10 of 50 pages                               |         4.9 ms |
| PDF page organization | Reorder 50 pages and rotate one              |        19.9 ms |
| PDF protection        | AES-256 protect / unlock 50 pages            | 21.6 / 22.1 ms |
| PDF page numbers      | 50 pages                                     |        17.1 ms |
| PDF watermark         | Tiled text, 50 pages                         |        48.5 ms |
| PDF form fill         | 50 text fields                               |        30.8 ms |
| PDF form flatten      | 50 text fields                               |        15.6 ms |
| PDF signing           | 5 pages of a 50-page PDF                     |         7.3 ms |
| PDF compression       | Representative PDF, lossless qpdf            |        15.7 ms |

PDF image encoding baseline: encoding 50 A4 pages at 300 DPI takes 2.9 s for PNG (9.6 MB) and 26.0 s for JPEG (9.0 MB) through the WASM codec path. PDF to image uses the native canvas encoder for PNG and JPEG; WebP, AVIF, GIF, and TIFF use the WASM path.

### Documents and data (Node)

| Operation           | Fixture                     |        Median |
| ------------------- | --------------------------- | ------------: |
| PDF text extraction | 10 pages / 100 pages        | 24.4 / 225 ms |
| PDF to Word         | 10 pages / 100 pages → DOCX | 33.8 / 256 ms |
| PDF to Excel        | 10 pages / 100 pages → XLSX | 24.0 / 209 ms |
| PDF to Markdown     | 20 pages                    |       41.5 ms |
| Word to PDF         | 10-page / 100-page DOCX     |  4.7 / 133 ms |
| Markdown to Word    | 60 sections → DOCX          |       26.7 ms |
| Markdown to PDF     | 60 sections → PDF           |       66.7 ms |
| Word to Markdown    | 60 sections → Markdown      |       15.9 ms |
| Word to PDF         | 60 sections → PDF           |       34.1 ms |
| PowerPoint to PDF   | 3 slides (process)          |        2.7 ms |
| PowerPoint to PDF   | 30 slides (core)            |        6.4 ms |
| Excel to PDF        | 2-sheet fixture (process)   |       0.10 ms |
| Excel to PDF        | 2000-row workbook (core)    |       11.7 ms |
| CSV to Excel        | 2000 rows                   |       11.3 ms |
| Excel to CSV        | 2000 rows                   |        8.3 ms |
| JSON to CSV         | 2000 rows                   |        8.4 ms |
| CSV to JSON         | 2000 rows                   |        4.7 ms |

### Blood cores (Node)

| Operation            | Fixture                                |                Median |
| -------------------- | -------------------------------------- | --------------------: |
| GIF encode           | Static 1200 × 800 / 10-frame 480 × 270 |        15.6 / 30.6 ms |
| GIF decode           | 10-frame animated GIF                  |               12.7 ms |
| TIFF encode / decode | 1200 × 800                             |          1.9 / 3.8 ms |
| QR code              | SVG / PNG / scan                       |   0.53 / 2.4 / 2.4 ms |
| Code 128             | SVG / PNG / scan                       | 0.01 / 0.33 / 0.23 ms |
| DOCX to Markdown     | 120 sections                           |               0.92 ms |
| Background removal   | 512 × 512 studio image                 |                1.5 ms |

### SVG tracing

SVG tracing timings are median WASM calls on the same machine. The fixtures are generated inside `apps/web/tests/libs/utils/vectorizer.bench.ts` and measure `vectorizer-core` without browser decoding or canvas work.

| Preset   | Fixture                          | Median |
| -------- | -------------------------------- | -----: |
| High     | 1024 × 1024 gradient/noise photo |  89 ms |
| Balanced | 1024 × 1024 gradient/noise photo |  54 ms |
| Line     | 1024 × 1024 gradient/noise photo |  21 ms |
| High     | 512 × 512 gradient/noise photo   |  31 ms |
| High     | 512 × 512 transparent graphic    |  11 ms |
| High     | 512 × 512 flat card              | 4.2 ms |

### Browser

Browser timings run in headless Chrome 159 in the same 2 vCPU orb through `pnpm bench:browser`. The script starts a temporary Vite dev server, exercises the browser worker and WASM paths, and writes `.amp/in/bench-browser.json`. Browser scan and PDF form timings include worker startup where the process creates a worker per request. Media timings reuse the worker started during warmup.

#### Images and codes

| Operation         | Fixture                                      |                Median |
| ----------------- | -------------------------------------------- | --------------------: |
| Image encode      | 1200 × 800 PNG → WebP, quality 80            |                117 ms |
| Image encode      | 1200 × 800 PNG → JPEG, quality 80            |                142 ms |
| Image encode      | 1200 × 800 PNG → AVIF, quality 80            |                203 ms |
| Image encode      | 1200 × 800 PNG → GIF, quality 80             |               69.1 ms |
| Image encode      | 1200 × 800 PNG → TIFF, quality 80            |               52.5 ms |
| Image encode      | HEIC → JPEG, `sample.heic`                   |                7.1 ms |
| Static GIF encode | 1200 × 800 RGBA → GIF                        |               16.1 ms |
| Image tools       | Convert PNG → WebP / compress PNG            |          120 / 781 ms |
| Image tools       | Resize 1200 × 800 PNG → 600 × 400 WebP       |               73.6 ms |
| Metadata cleaner  | JPEG comment / PNG tEXt chunk                |          1.2 / 6.1 ms |
| Favicon generator | 1200 × 800 PNG → 6 icons + ZIP               |                153 ms |
| Image watermark   | Tiled text, 1200 × 800 PNG → JPEG            |                258 ms |
| SVG to image      | 1024 × 1024 → PNG                            |                 35 ms |
| Remove background | 512 × 512 studio PNG                         |               11.6 ms |
| Images to PDF     | 10 × 1200 × 800 PNG → one PDF                |                341 ms |
| Images to PDF     | 10 × 1200 × 800 JPEG → one PDF (passthrough) |                1.6 ms |
| SVG tracing       | High / Balanced / Line, 1024 × 1024 photo    | 90.7 / 55.1 / 22.6 ms |
| SVG tracing       | High, 512 × 512 photo / transparent / card   |  32.3 / 10.8 / 4.2 ms |
| QR code           | SVG generate / scan                          |          0.7 / 217 ms |
| Code 128          | PNG generate / scan                          |          0.5 / 197 ms |

#### PDF and documents

| Operation             | Fixture                                 |             Median |
| --------------------- | --------------------------------------- | -----------------: |
| PDF text extraction   | 100 pages                               |             241 ms |
| PDF merge             | 75 pages from two PDFs                  |            16.1 ms |
| PDF split             | 50 pages into 10 chunks / single pages  |     13.3 / 27.8 ms |
| PDF extract           | 10 of 50 pages                          |             7.5 ms |
| PDF page organization | Reorder 50 pages and rotate one         |            12.1 ms |
| PDF protection        | AES-256 protect / unlock 50 pages       |     21.3 / 23.7 ms |
| PDF page numbers      | 50 pages                                |            15.0 ms |
| PDF watermark         | Tiled text, 50 pages                    |            37.3 ms |
| PDF forms             | Inspect / fill / flatten 25 fields      | 248 / 291 / 275 ms |
| PDF signing           | 5 pages of a 50-page PDF                |             5.8 ms |
| PDF to image          | 5 pages at 150 DPI → PNG / JPEG         |       106 / 115 ms |
| PDF compression       | Lossless 100-page / image recompression |      35.4 / 129 ms |
| PDF to Word           | 20 pages → DOCX                         |             165 ms |
| PDF to Excel          | 20 pages → XLSX                         |             161 ms |
| PDF to Markdown       | 20 pages                                |             155 ms |
| Markdown to Word      | 60 sections → DOCX                      |            20.4 ms |
| Markdown to PDF       | 60 sections → PDF                       |            64.4 ms |
| Word to Markdown      | 60 sections → Markdown                  |            17.3 ms |
| Word to PDF           | 60 sections → PDF                       |            37.6 ms |
| PowerPoint to PDF     | 30 slides                               |            18.2 ms |
| Excel to PDF          | 2-sheet fixture / 2000-row workbook     |      1.2 / 13.8 ms |
| CSV to Excel          | 2000 rows                               |            11.7 ms |
| Excel to CSV          | 2000 rows                               |            11.4 ms |
| JSON to CSV           | 2000 rows                               |            11.6 ms |
| CSV to JSON           | 2000 rows                               |             6.5 ms |

#### Media

| Operation    | Fixture                   |  Median |
| ------------ | ------------------------- | ------: |
| Video to GIF | 1.5 s clip, 240 px, 8 fps |  7.8 ms |
| Video to MP3 | 0.5 s tone clip           | 76.6 ms |

OCR (which downloads the PaddleOCR model) and the social media downloader (which needs network access) are not part of the benchmark suite. The Node benchmark fixtures live in `apps/web/tests/**/*.bench.ts`. Run them with `pnpm bench`; results are written under `.amp/in/`. Browser benchmarks need `agent-browser` with Chromium installed; set `BROWSER_BENCH_URL` to reuse an existing dev server instead of starting Vite.

## Development

Requirements: Node.js 24 or newer, pnpm 12, and Blood 0.0.28 with Clang 16+ for rebuilding WebAssembly packages.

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
pnpm moon projects    # List the Yohaku and Blood Moon projects
pnpm moon run yohaku:check # Run the app checks through Moon
pnpm moon run web:build # Build the web app through Moon
pnpm moon run web:test # Run the web app tests through Moon
pnpm moon run blood-qr:test # Run one Blood package task
pnpm exec moon ci     # Run affected CI tasks through Moon
pnpm packages:build   # Build npm-ready Blood core package directories
pnpm packages:pack    # Build and pack Blood core tarballs
pnpm packages:publish # Publish Blood core packages to npm
```

Run one test file with `pnpm test:run tests/path/to/test.test.ts`. Read [AGENTS.md](AGENTS.md) and [.agents/CONTEXT.md](.agents/CONTEXT.md) before making architectural changes. Blood packages live under `packages/`; their generated browser packages are committed under `apps/web/src/libs/wasm/` so the app build does not require the Blood toolchain.

The repository is a pnpm workspace with the web app in `apps/web` and the Blood packages in `packages/`. [Moonrepo](https://moonrepo.dev/) orchestrates three project kinds: the root `yohaku` project, the `web` app project, and the `blood-*` Blood package projects. Moon tasks are `typecheck`, `test`, and `build` on `web`; `build`, `test`, and `pack` per Blood package; and `check`, `wasm-test`, `pack`, and `fuzz` on `yohaku`. CI runs `moon ci` for affected tasks; Moon runs the tools directly, while pnpm installs dependencies and links workspace packages. Moon uses the system Node.js and pnpm toolchain.

The Blood cores are also packaged as standalone WebAssembly (WASM) npm libraries. See [packages/README.md](packages/README.md) for the package list, install and usage examples, tarball packing, and the manual npm publish workflow. A separate repository is not needed; the sources and publishable packages stay in this repository.

[Formal model coverage](apps/web/verification/coverage.md) lists the properties Spock checks for each tool. [Implementation contracts](apps/web/verification/contracts.md) link to the Vitest tests that exercise real code.

## Architecture

Yohaku is a TanStack Start application deployed to Cloudflare Workers with Alchemy. Feature pages and UI live in `apps/web/src/features/`; routes stay thin. Client-side processing is organized behind Effect services. Image codecs use WebAssembly where appropriate, PDF rendering uses pdf.js, spreadsheet, Word, PowerPoint, GIF, TIFF, SVG tracing, QR/barcode, Word→Markdown, CSV/JSON/XLSX, and PDF image decoding cores use Blood/WASM, image-to-PDF assembly and background removal use Blood/WASM cores, and media conversion uses Mediabunny with browser-native decoding and a LAME WASM MP3 encoder in a worker. Public Instagram and Facebook link resolution uses a Blood/WASM parser behind a browser fetch bridge; the Worker only validates and streams allowlisted upstream requests. UI components use Base UI with Material Design 3 styling.

## Deployment

GitHub Actions checks changes and deploys `main` after checks pass. Configure the repository's `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` Actions secrets for deployment. The token needs the Cloudflare permissions documented in [AGENTS.md](AGENTS.md); never commit credentials.

For a manual production deployment, authenticate Alchemy with `pnpm --filter yohaku-web exec alchemy profile edit --add Cloudflare`, then run:

```sh
pnpm run deploy
```

`pnpm run destroy` removes the production stack and its managed resources; use it only when intentionally decommissioning the deployment.

## License

See the repository license file, if present, for terms governing Yohaku's source code. Third-party libraries and codecs retain their own licenses.
