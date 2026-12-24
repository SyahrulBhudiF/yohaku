/* @ts-self-types="./image_pdf_core.d.ts" */

const ERROR_MESSAGES = {
  2: "image metadata is incomplete",
  3: "image data is truncated",
  4: "image data has trailing bytes",
  5: "image has no pixels",
  6: "This image is larger than 24 megapixels.",
  7: "unsupported image format",
  8: "Could not decode the image.",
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
    module_or_path = new URL("image_pdf_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("image PDF wasm allocation failed")
  return { ptr, size }
}

export function build_pdf(data, lengths, formats, page_size) {
  if (wasm === null) throw new Error("image PDF wasm is not initialized")

  const input = data instanceof Uint8Array ? data : Uint8Array.from(data)
  const lengthValues = lengths instanceof Uint32Array ? lengths : Uint32Array.from(lengths)
  const formatValues = formats instanceof Uint8Array ? formats : Uint8Array.from(formats)
  const pageSize = new TextEncoder().encode(page_size)

  const dataBuf = allocate(input.length)
  const lengthsBuf = allocate(lengthValues.length * 4)
  const formatsBuf = allocate(formatValues.length)
  const pageSizeBuf = allocate(pageSize.length)

  const free = (buf) => wasm.blood_free(buf.ptr, buf.size)

  try {
    new Uint8Array(wasm.memory.buffer, dataBuf.ptr, input.length).set(input)
    new Uint32Array(wasm.memory.buffer, lengthsBuf.ptr, lengthValues.length).set(lengthValues)
    new Uint8Array(wasm.memory.buffer, formatsBuf.ptr, formatValues.length).set(formatValues)
    new Uint8Array(wasm.memory.buffer, pageSizeBuf.ptr, pageSize.length).set(pageSize)

    const run = (capacity) => {
      const outputBuf = allocate(capacity)
      let packed

      try {
        packed = wasm.build_pdf(
          dataBuf.ptr,
          input.length,
          lengthsBuf.ptr,
          lengthValues.length,
          formatsBuf.ptr,
          formatValues.length,
          pageSizeBuf.ptr,
          pageSize.length,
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

      throw new Error(ERROR_MESSAGES[status] ?? "Could not create the PDF.")
    }

    let capacity = Math.max(65536, input.length * 2 + 65536)
    let outcome = run(capacity)

    if (outcome.needed !== undefined) {
      capacity = outcome.needed
      outcome = run(capacity)
    }

    if (outcome.result === undefined) {
      throw new Error("Could not create the PDF.")
    }

    return outcome.result
  } finally {
    free(dataBuf)
    free(lengthsBuf)
    free(formatsBuf)
    free(pageSizeBuf)
  }
}
