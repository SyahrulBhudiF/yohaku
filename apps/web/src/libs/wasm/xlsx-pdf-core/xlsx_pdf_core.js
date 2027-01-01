/* @ts-self-types="./xlsx_pdf_core.d.ts" */

const ERROR_MESSAGES = {
  2: "Choose a supported page size.",
  3: "Choose a supported page orientation.",
  4: "This file is not a readable .xlsx workbook.",
  5: "This workbook has no readable sheets.",
  6: "This workbook has more than 180,000 rows. Split it before converting.",
  7: "This workbook has more than 2,048 columns. Split it before converting.",
  8: "This workbook would create more than 5,000 PDF pages.",
}

let wasm = null
let initPromise

function finalize(instance) {
  wasm = instance.exports
  if (typeof wasm.__wasm_call_ctors === "function") wasm.__wasm_call_ctors()
  return wasm
}

export function initSync(module) {
  if (wasm !== null) return wasm
  if (module !== undefined && Object.getPrototypeOf(module) === Object.prototype) {
    ({ module } = module)
  }
  const bytes = module instanceof WebAssembly.Module ? module : new WebAssembly.Module(module)
  return finalize(new WebAssembly.Instance(bytes, {}))
}

export default async function init(module_or_path) {
  if (wasm !== null) return wasm
  if (initPromise === undefined) {
    initPromise = initOnce(module_or_path).catch((cause) => {
      initPromise = undefined
      throw cause
    })
  }
  return initPromise
}

async function initOnce(module_or_path) {
  if (
    module_or_path !== undefined &&
    Object.getPrototypeOf(module_or_path) === Object.prototype
  ) {
    ({ module_or_path } = module_or_path)
  }
  if (module_or_path === undefined) {
    module_or_path = new URL("xlsx_pdf_core_bg.wasm", import.meta.url)
  }
  if (
    typeof module_or_path === "string" ||
    (typeof Request === "function" && module_or_path instanceof Request) ||
    (typeof URL === "function" && module_or_path instanceof URL)
  ) {
    const response = await fetch(module_or_path)
    if (!response.ok) {
      throw new Error(
        `failed to fetch Wasm: ${response.status} ${response.statusText} fetching '${response.url}'`,
      )
    }
    module_or_path = await response.arrayBuffer()
  }
  if (module_or_path instanceof WebAssembly.Module) {
    return finalize(new WebAssembly.Instance(module_or_path, {}))
  }
  const { instance } = await WebAssembly.instantiate(module_or_path, {})
  return finalize(instance)
}

function allocate(bytes) {
  const size = bytes === 0 ? 1 : bytes
  const ptr = wasm.blood_alloc(size, 1) >>> 0
  if (ptr === 0) throw new Error("xlsx PDF wasm allocation failed")
  return { ptr, size }
}

/**
 * Converts a workbook to PDF. `font` is an optional TrueType font (glyf
 * outlines) that draws text outside Windows-1252; without it, or when the
 * workbook text fits Windows-1252, the PDF uses the standard Helvetica fonts.
 */
export function convert_xlsx_to_pdf(bytes, page_size, orientation, font) {
  if (wasm === null) throw new Error("xlsx PDF wasm is not initialized")

  const input = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const pageSize = new TextEncoder().encode(page_size)
  const orientationBytes = new TextEncoder().encode(orientation)
  const fontBytes =
    font === undefined || font === null
      ? null
      : font instanceof Uint8Array
        ? font
        : Uint8Array.from(font)

  const inputBuf = allocate(input.length)
  const pageSizeBuf = allocate(pageSize.length)
  const orientationBuf = allocate(orientationBytes.length)
  const fontBuf = fontBytes === null || fontBytes.length === 0 ? null : allocate(fontBytes.length)
  const free = (buf) => wasm.blood_free(buf.ptr, buf.size)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
    new Uint8Array(wasm.memory.buffer, pageSizeBuf.ptr, pageSize.length).set(pageSize)
    new Uint8Array(wasm.memory.buffer, orientationBuf.ptr, orientationBytes.length).set(
      orientationBytes,
    )
    if (fontBuf !== null) {
      new Uint8Array(wasm.memory.buffer, fontBuf.ptr, fontBytes.length).set(fontBytes)
    }

    const run = (capacity) => {
      const outputBuf = allocate(capacity)
      let packed

      try {
        packed =
          fontBuf === null
            ? wasm.convert_xlsx_to_pdf(
                inputBuf.ptr,
                input.length,
                pageSizeBuf.ptr,
                pageSize.length,
                orientationBuf.ptr,
                orientationBytes.length,
                outputBuf.ptr,
                capacity,
              )
            : wasm.convert_xlsx_to_pdf_with_font(
                inputBuf.ptr,
                input.length,
                pageSizeBuf.ptr,
                pageSize.length,
                orientationBuf.ptr,
                orientationBytes.length,
                fontBuf.ptr,
                fontBytes.length,
                outputBuf.ptr,
                capacity,
              )
      } catch (cause) {
        free(outputBuf)
        throw cause
      }

      const value = typeof packed === "bigint" ? packed : BigInt(packed)
      const status = Number(value >> 32n)
      const amount = Number(value & 0xffffffffn)

      if (status === 0) {
        const result = new Uint8Array(wasm.memory.buffer, outputBuf.ptr, amount).slice()
        free(outputBuf)
        return { result }
      }

      free(outputBuf)

      if (status === 1) return { needed: amount }

      throw new Error(ERROR_MESSAGES[status] ?? "Could not convert this workbook.")
    }

    // Allow highly compressed text to expand without reserving 20x large media files.
    let outcome = run(Math.min(input.length * 20 + 65536, input.length * 2 + 1048576))

    if (outcome.needed !== undefined) outcome = run(outcome.needed)

    if (outcome.result === undefined) {
      throw new Error("Could not convert this workbook.")
    }

    return outcome.result
  } finally {
    free(inputBuf)
    free(pageSizeBuf)
    free(orientationBuf)
    if (fontBuf !== null) free(fontBuf)
  }
}
