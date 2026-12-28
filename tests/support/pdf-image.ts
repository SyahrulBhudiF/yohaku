import { readFileSync } from "node:fs"

import { initPdfImageForTests } from "@/libs/utils/pdf-image-wasm"

export const initPdfImage = () =>
  initPdfImageForTests(
    new WebAssembly.Module(
      readFileSync(
        new URL("../../src/libs/wasm/pdf-image-core/pdf_image_core_bg.wasm", import.meta.url),
      ),
    ),
  )
