#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ -f "$HOME/.cargo/env" ]]; then
  # shellcheck disable=SC1091
  . "$HOME/.cargo/env"
fi

if [[ -d "$HOME/.blood/bin" ]]; then
  export PATH="$HOME/.blood/bin:$PATH"
fi

if [[ -z "${BLOOD_CC:-}" ]]; then
  if command -v clang >/dev/null 2>&1; then
    export BLOOD_CC=clang
  elif command -v clang-16 >/dev/null 2>&1; then
    export BLOOD_CC=clang-16
  fi
fi

if [[ -z "${BLOOD_WASM_LD:-}" ]]; then
  if command -v wasm-ld >/dev/null 2>&1; then
    export BLOOD_WASM_LD=wasm-ld
  elif command -v wasm-ld-16 >/dev/null 2>&1; then
    export BLOOD_WASM_LD=wasm-ld-16
  fi
fi

case "${1:-build}" in
  build)
    wasm-pack build packages/xlsx-pdf-core --target web --release \
      --out-dir ../../src/libs/wasm/xlsx-pdf-core
    (
      cd packages/background-removal-core
      blood build background_removal_core.root --cdylib --target wasm32-unknown-unknown \
        -o ../../src/libs/wasm/background-removal-core/background_removal_core_bg.wasm
    )
    chmod 644 src/libs/wasm/background-removal-core/background_removal_core_bg.wasm
    (
      cd packages/image-pdf-core
      blood build image_pdf_core.root --cdylib --target wasm32-unknown-unknown \
        -o ../../src/libs/wasm/image-pdf-core/image_pdf_core_bg.wasm
    )
    chmod 644 src/libs/wasm/image-pdf-core/image_pdf_core_bg.wasm
    wasm-pack build packages/word-pdf-core --target web --release \
      --out-dir ../../src/libs/wasm/word-pdf-core
    wasm-pack build packages/pptx-pdf-core --target web --release \
      --out-dir ../../src/libs/wasm/pptx-pdf-core
    wasm-pack build packages/social-media-core --target web --release \
      --out-dir ../../src/libs/wasm/social-media-core
    wasm-pack build packages/gif-core --target web --release \
      --out-dir ../../src/libs/wasm/gif-core
    # wasm-pack marks its output directory with a catch-all .gitignore and
    # copies the crate README. The generated packages are committed instead.
    rm -f src/libs/wasm/xlsx-pdf-core/.gitignore src/libs/wasm/xlsx-pdf-core/README.md
    rm -f src/libs/wasm/word-pdf-core/.gitignore src/libs/wasm/word-pdf-core/README.md
    rm -f src/libs/wasm/pptx-pdf-core/.gitignore src/libs/wasm/pptx-pdf-core/README.md
    rm -f src/libs/wasm/social-media-core/.gitignore src/libs/wasm/social-media-core/README.md
    rm -f src/libs/wasm/gif-core/.gitignore src/libs/wasm/gif-core/README.md
    ;;
  test)
    (cd packages/background-removal-core && blood check && blood test)
    (cd packages/image-pdf-core && blood check && blood test)
    for manifest in packages/*/Cargo.toml; do
      cargo fmt --manifest-path "$manifest" --check
      cargo test --locked --manifest-path "$manifest"
    done
    ;;
  *)
    echo "usage: $0 [build|test]" >&2
    exit 1
    ;;
esac
