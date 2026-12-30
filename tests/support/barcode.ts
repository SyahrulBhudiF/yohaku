import { readFileSync } from "node:fs"

import { initBarcodeForTests } from "@/libs/utils/barcode-wasm"

export const initBarcode = () =>
  initBarcodeForTests(
    new WebAssembly.Module(
      readFileSync(
        new URL("../../src/libs/wasm/barcode-core/barcode_core_bg.wasm", import.meta.url),
      ),
    ),
  )
