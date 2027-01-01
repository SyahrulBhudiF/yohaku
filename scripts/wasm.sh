#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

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

# Keep Blood's default optimization level. `--opt=z` saves 10-17% Wasm size
# but measured 1.22-1.35x slower GIF encoding and 1.46x slower Word conversion.
# Full LTO avoids the Blood 0.0.28 ThinLTO cross-shard regression and shrinks
# output; keep it explicit for wasm32 release builds.
BLOOD_PACKAGES=(
  "background-removal-core background_removal_core.root background_removal_core_bg.wasm"
  "image-pdf-core image_pdf_core.root image_pdf_core_bg.wasm"
  "xlsx-pdf-core xlsx_pdf_core.root xlsx_pdf_core_bg.wasm"
  "word-pdf-core word_pdf_core.root word_pdf_core_bg.wasm"
  "pptx-pdf-core pptx_pdf_core.root pptx_pdf_core_bg.wasm"
  "gif-core gif_core.root gif_core_bg.wasm"
  "social-media-core social_media_core.root social_media_core_bg.wasm"
  "tabular-core tabular_core.root tabular_core_bg.wasm"
  "pdf-image-core pdf_image_core.root pdf_image_core_bg.wasm"
  "vectorizer-core vectorizer_core.root vectorizer_core_bg.wasm"
  "barcode-core barcode_core.root barcode_core_bg.wasm"
  "qr-core qr_core.root qr_core_bg.wasm"
  "tiff-core tiff_core.root tiff_core_bg.wasm"
  "document-core document_core.root document_core_bg.wasm"
)

prepare_blood() {
  local dir="$1"

  (
    cd "packages/$dir"
    if [[ -f package.lock ]]; then
      blood pkg fetch
    fi
  )
}

build_blood() {
  local dir="$1"
  local entry="$2"
  local output="$3"

  prepare_blood "$dir"
  (
    cd "packages/$dir"
    blood build "$entry" --cdylib --target wasm32-unknown-unknown --lto full \
      -o "../../apps/web/src/libs/wasm/$dir/$output"
  )
  chmod 644 "apps/web/src/libs/wasm/$dir/$output"
}

filter="${2:-}"

matches_filter() {
  [[ -z "$filter" || "$1" == "$filter" ]]
}

case "${1:-build}" in
  build)
    for spec in "${BLOOD_PACKAGES[@]}"; do
      read -r dir entry output <<<"$spec"
      matches_filter "$dir" || continue
      build_blood "$dir" "$entry" "$output"
    done
    ;;
  test)
    for spec in "${BLOOD_PACKAGES[@]}"; do
      read -r dir _ _ <<<"$spec"
      matches_filter "$dir" || continue
      prepare_blood "$dir"
      (cd "packages/$dir" && blood check && blood test && blood lint)
    done
    ;;
  *)
    echo "usage: $0 [build|test]" >&2
    exit 1
    ;;
esac
