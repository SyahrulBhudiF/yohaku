# Blood core libraries

The 14 Blood/WASM cores live in this repository and can also be distributed as
standalone **WebAssembly (WASM) libraries** packaged as scoped npm packages.
They can be installed from npm, or built and downloaded as `.tgz` npm tarballs.
A separate repository is not needed: the Blood sources, native tests, generated
wrappers, and npm packaging stay together.

| npm package                       | Source                             | What it does                                        |
| --------------------------------- | ---------------------------------- | --------------------------------------------------- |
| `@yohaku/background-removal-core` | `packages/background-removal-core` | Non-AI matte for uniform studio backgrounds         |
| `@yohaku/barcode-core`            | `packages/barcode-core`            | Code 128, EAN-13, and UPC-A generation and scanning |
| `@yohaku/document-core`           | `packages/document-core`           | DOCX to Markdown extraction                         |
| `@yohaku/gif-core`                | `packages/gif-core`                | Animated GIF89a encoding and decoding               |
| `@yohaku/image-pdf-core`          | `packages/image-pdf-core`          | Image-only PDFs from PNG and JPEG bytes             |
| `@yohaku/pdf-image-core`          | `packages/pdf-image-core`          | PDF image XObject streams to RGBA pixels            |
| `@yohaku/pptx-pdf-core`           | `packages/pptx-pdf-core`           | PowerPoint slides to PDF                            |
| `@yohaku/qr-core`                 | `packages/qr-core`                 | QR code generation and scanning                     |
| `@yohaku/social-media-core`       | `packages/social-media-core`       | Public Instagram and Facebook metadata parsing      |
| `@yohaku/tabular-core`            | `packages/tabular-core`            | CSV, JSON, and XLSX conversion                      |
| `@yohaku/tiff-core`               | `packages/tiff-core`               | Baseline TIFF encoding and decoding                 |
| `@yohaku/vectorizer-core`         | `packages/vectorizer-core`         | RGBA image to SVG tracing                           |
| `@yohaku/word-pdf-core`           | `packages/word-pdf-core`           | Word DOCX documents to PDF                          |
| `@yohaku/xlsx-pdf-core`           | `packages/xlsx-pdf-core`           | Excel XLSX workbooks to PDF tables                  |

Each package contains the generated JavaScript wrapper, TypeScript declarations,
the `.wasm` binary, a Node.js entry that loads the bundled binary, and the
core's README.

## Install

```sh
pnpm add @yohaku/qr-core
```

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
import init, { qr_generate } from "@yohaku/qr-core"

await init()

const svg = new TextDecoder().decode(
  qr_generate(new TextEncoder().encode("https://yohaku.ryuko.my.id"), true),
)
```

To supply the binary yourself, use the `./wasm` export:

```js
import { readFile } from "node:fs/promises"
import init from "@yohaku/qr-core"

await init(await readFile(new URL(import.meta.resolve("@yohaku/qr-core/wasm"))))
```

## Build and publish

Generated wrappers come from `src/libs/wasm/<core>/`. Run `pnpm wasm:build` after
changing Blood source. Packaging copies those generated files into
`dist-packages/` with scoped npm manifests and Node entries.

```sh
pnpm packages:build                  # Build package directories
pnpm packages:pack                   # Build and create dist-packages/tarballs/*.tgz
pnpm packages:publish qr-core --dry-run
pnpm packages:publish                # Publish all packages; requires npm auth
```

Versions come from `packages/<core>/package.blood`. The default npm scope is
`@yohaku`; override it with `--scope=@name` or `YOHAKU_PACKAGE_SCOPE=@name`.

The manual **Packages** GitHub Actions workflow builds and packs all tarballs,
uploads them as an artifact, and publishes when `dry_run` is false. Configure
the repository secret `NPM_TOKEN` with npm publish access, and set the
repository variable `YOHAKU_PACKAGE_SCOPE` if the npm scope is not `@yohaku`.

Before a public release, add a root `LICENSE` file. The packaging script copies
it into each tarball and uses the root `package.json` `license` field when
present.
