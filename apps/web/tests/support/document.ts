import { readFileSync } from "node:fs"

import { initDocumentCoreForTests } from "@/libs/utils/document-wasm"

export const initDocumentCore = () =>
  initDocumentCoreForTests(
    new WebAssembly.Module(
      readFileSync(
        new URL("../../src/libs/wasm/document-core/document_core_bg.wasm", import.meta.url),
      ),
    ),
  )
