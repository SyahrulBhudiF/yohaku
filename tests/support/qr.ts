import { readFileSync } from "node:fs"

import { initQrForTests } from "@/libs/utils/qr-wasm"

export const initQr = () =>
  initQrForTests(
    new WebAssembly.Module(
      readFileSync(new URL("../../src/libs/wasm/qr-core/qr_core_bg.wasm", import.meta.url)),
    ),
  )
