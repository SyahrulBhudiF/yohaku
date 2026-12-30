/* @ts-self-types="./pptx_pdf_core.d.ts" */

const ERROR_MESSAGES = {
  2: "This file is not a readable .pptx presentation.",
  3: "This presentation is password-protected. Remove the password and save it as .pptx.",
  4: "This presentation has no slides.",
  5: "Presentations can have at most 1,000 slides.",
  6: "This presentation has too many shapes to render (limit 40000).",
  7: "This presentation has too many table cells to render (limit 40000).",
  8: "This presentation has more than 500 images.",
  9: "An image in this presentation is larger than 50 megapixels.",
  10: "A part of this presentation is larger than 128 MB.",
  11: "This presentation expands to more than 512 MB.",
  12: "This presentation has more than 16 MB of text.",
  13: "The PDF could not be written.",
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
    module_or_path = new URL("pptx_pdf_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("PPTX PDF wasm allocation failed")
  return { ptr, size }
}

export function convert_pptx_to_pdf(bytes) {
  if (wasm === null) throw new Error("PPTX PDF wasm is not initialized")

  const input = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const inputBuf = allocate(input.length)
  const free = (buf) => wasm.blood_free(buf.ptr, buf.size)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)

    const run = (capacity) => {
      const outputBuf = allocate(capacity)
      let packed

      try {
        packed = wasm.convert_pptx_to_pdf(inputBuf.ptr, input.length, outputBuf.ptr, capacity)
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

      throw new Error(ERROR_MESSAGES[status] ?? "Could not convert this presentation.")
    }

    // Allow highly compressed text to expand without reserving 20x large media files.
    let outcome = run(Math.min(input.length * 20 + 65536, input.length * 2 + 1048576))

    if (outcome.needed !== undefined) outcome = run(outcome.needed)

    if (outcome.result === undefined) {
      throw new Error("Could not convert this presentation.")
    }

    return outcome.result
  } finally {
    free(inputBuf)
  }
}
