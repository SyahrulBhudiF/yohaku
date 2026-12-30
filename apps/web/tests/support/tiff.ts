import { readFileSync } from "node:fs"

import { initTiffForTests } from "@/libs/utils/tiff-wasm"

export const initTiff = () =>
  initTiffForTests(
    new WebAssembly.Module(
      readFileSync(new URL("../../src/libs/wasm/tiff-core/tiff_core_bg.wasm", import.meta.url)),
    ),
  )
