import { readFileSync } from "node:fs"

import { initGifCoreForTests } from "@/libs/utils/gif-wasm"

export const initGifCore = () =>
  initGifCoreForTests(
    new WebAssembly.Module(
      readFileSync(new URL("../../src/libs/wasm/gif-core/gif_core_bg.wasm", import.meta.url)),
    ),
  )
