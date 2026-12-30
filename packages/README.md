# Blood libraries

The 14 Blood/WASM libraries live in this repository and can also be distributed as
standalone **WebAssembly (WASM) libraries** packaged as scoped npm packages.
They can be installed from npm, or built and downloaded as `.tgz` npm tarballs.
A separate repository is not needed: the Blood sources, native tests, generated
wrappers, and npm packaging stay together.

| npm package                         | Source                             | What it does                                        |
| ----------------------------------- | ---------------------------------- | --------------------------------------------------- |
| `@ryuko4w/blood-background-removal` | `packages/background-removal-core` | Non-AI matte for uniform studio backgrounds         |
| `@ryuko4w/blood-barcode`            | `packages/barcode-core`            | Code 128, EAN-13, and UPC-A generation and scanning |
| `@ryuko4w/blood-document`           | `packages/document-core`           | DOCX to Markdown extraction                         |
| `@ryuko4w/blood-gif`                | `packages/gif-core`                | Animated GIF89a encoding and decoding               |
| `@ryuko4w/blood-image-pdf`          | `packages/image-pdf-core`          | Image-only PDFs from PNG and JPEG bytes             |
| `@ryuko4w/blood-pdf-image`          | `packages/pdf-image-core`          | PDF image XObject streams to RGBA pixels            |
| `@ryuko4w/blood-pptx-pdf`           | `packages/pptx-pdf-core`           | PowerPoint slides to PDF                            |
| `@ryuko4w/blood-qr`                 | `packages/qr-core`                 | QR code generation and scanning                     |
| `@ryuko4w/blood-social-media`       | `packages/social-media-core`       | Public Instagram and Facebook metadata parsing      |
| `@ryuko4w/blood-tabular`            | `packages/tabular-core`            | CSV, JSON, and XLSX conversion                      |
| `@ryuko4w/blood-tiff`               | `packages/tiff-core`               | Baseline TIFF encoding and decoding                 |
| `@ryuko4w/blood-vectorizer`         | `packages/vectorizer-core`         | RGBA image to SVG tracing                           |
| `@ryuko4w/blood-word-pdf`           | `packages/word-pdf-core`           | Word DOCX documents to PDF                          |
| `@ryuko4w/blood-xlsx-pdf`           | `packages/xlsx-pdf-core`           | Excel XLSX workbooks to PDF tables                  |

Each package contains the generated JavaScript wrapper, TypeScript declarations,
the `.wasm` binary, a Node.js entry that loads the bundled binary, and the
library's README.

## Install

```sh
npm install @ryuko4w/blood-qr
pnpm add @ryuko4w/blood-qr
yarn add @ryuko4w/blood-qr
bun add @ryuko4w/blood-qr
vp add @ryuko4w/blood-qr
```

`vp` is the Vite+ CLI and delegates to the package manager detected in your project.

To install from a local tarball instead, pack the packages and add one:

```sh
pnpm packages:pack
pnpm add ./dist-packages/tarballs/yohaku-qr-core-0.1.0.tgz
```

## Use

The default export initializes the WebAssembly module. In browsers, `init()`
fetches the bundled `.wasm`; the Node.js entry reads it from disk. Named
functions and classes are exported after initialization and have full
TypeScript declarations.

```js
import init, { qr_generate } from "@ryuko4w/blood-qr"

await init()

const svg = new TextDecoder().decode(
  qr_generate(new TextEncoder().encode("https://yohaku.ryuko.my.id"), true),
)
```

To supply the binary yourself, use the `./wasm` export:

```js
import { readFile } from "node:fs/promises"
import init from "@ryuko4w/blood-qr"

await init(await readFile(new URL(import.meta.resolve("@ryuko4w/blood-qr/wasm"))))
```

## Build and publish

Generated wrappers come from `apps/web/src/libs/wasm/<core>/`. Run `pnpm wasm:build` after
changing Blood source. Packaging copies those generated files into
`dist-packages/` with scoped npm manifests and Node entries.

Each Blood source package under `packages/` is a pnpm workspace project and a
Moon project named `blood-<name>`. Use Moon for per-package tasks:

```sh
pnpm moon projects
pnpm moon run blood-qr:build
pnpm moon run blood-qr:test
pnpm moon run blood-qr:pack
```

The `yohaku` root project exposes `check`, `wasm-test`, `packages`, `pack`, and
`fuzz`; the `web` project in `apps/web` exposes `typecheck`, `test`, and
`build`. Moon runs the tools directly; pnpm is used for dependency installation
and workspace linking.

```sh
pnpm packages:build                  # Build package directories
pnpm packages:pack                   # Build and create dist-packages/tarballs/*.tgz
pnpm packages:publish qr-core --dry-run
pnpm packages:publish                # Publish all packages; requires npm auth
```

Versions come from `packages/<core>/package.blood`. The default npm scope is
`@ryuko4w`; override it with `--scope=@name` or `YOHAKU_PACKAGE_SCOPE=@name`.

The manual **Packages** GitHub Actions workflow builds and packs all tarballs,
uploads them as an artifact, and publishes when `dry_run` is false. Configure
the repository secret `NPM_TOKEN` with npm publish access, and set the
repository variable `YOHAKU_PACKAGE_SCOPE` if the npm scope is not `@ryuko4w`.

Before a public release, add a root `LICENSE` file. The packaging script copies
it into each tarball and uses the root `package.json` `license` field when
present.
