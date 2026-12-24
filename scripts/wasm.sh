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

BLOOD_PACKAGES=(
  "background-removal-core background_removal_core.root background_removal_core_bg.wasm"
  "image-pdf-core image_pdf_core.root image_pdf_core_bg.wasm"
  "xlsx-pdf-core xlsx_pdf_core.root xlsx_pdf_core_bg.wasm"
  "word-pdf-core word_pdf_core.root word_pdf_core_bg.wasm"
  "gif-core gif_core.root gif_core_bg.wasm"
)

build_blood() {
  local dir="$1"
  local entry="$2"
  local output="$3"

  (
    cd "packages/$dir"
    blood build "$entry" --cdylib --target wasm32-unknown-unknown \
      -o "../../src/libs/wasm/$dir/$output"
  )
  chmod 644 "src/libs/wasm/$dir/$output"
}

case "${1:-build}" in
  build)
    for spec in "${BLOOD_PACKAGES[@]}"; do
      read -r dir entry output <<<"$spec"
      build_blood "$dir" "$entry" "$output"
    done
    wasm-pack build packages/pptx-pdf-core --target web --release \
      --out-dir ../../src/libs/wasm/pptx-pdf-core
    wasm-pack build packages/social-media-core --target web --release \
      --out-dir ../../src/libs/wasm/social-media-core
    # wasm-pack marks its output directory with a catch-all .gitignore and
    # copies the crate README. The generated packages are committed instead.
    rm -f src/libs/wasm/pptx-pdf-core/.gitignore src/libs/wasm/pptx-pdf-core/README.md
    rm -f src/libs/wasm/social-media-core/.gitignore src/libs/wasm/social-media-core/README.md
    ;;
  test)
    for spec in "${BLOOD_PACKAGES[@]}"; do
      read -r dir _ _ <<<"$spec"
      (cd "packages/$dir" && blood check && blood test && blood lint)
    done
    for manifest in packages/pptx-pdf-core/Cargo.toml packages/social-media-core/Cargo.toml; do
      cargo fmt --manifest-path "$manifest" --check
      cargo test --locked --manifest-path "$manifest"
    done
    ;;
  *)
    echo "usage: $0 [build|test]" >&2
    exit 1
    ;;
esac
