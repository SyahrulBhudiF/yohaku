import { readFileSync } from "node:fs"

import { initTabularCoreForTests } from "@/libs/utils/tabular-wasm"

export const initTabularCore = () =>
  initTabularCoreForTests(
    new WebAssembly.Module(
      readFileSync(
        new URL("../../src/libs/wasm/tabular-core/tabular_core_bg.wasm", import.meta.url),
      ),
    ),
  )
