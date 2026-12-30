import { readFileSync } from "node:fs"

import { initVectorizerForTests } from "@/libs/utils/vectorizer-wasm"

export const initVectorizer = () =>
  initVectorizerForTests(
    new WebAssembly.Module(
      readFileSync(
        new URL("../../src/libs/wasm/vectorizer-core/vectorizer_core_bg.wasm", import.meta.url),
      ),
    ),
  )
