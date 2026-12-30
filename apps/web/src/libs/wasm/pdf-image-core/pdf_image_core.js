/* @ts-self-types="./pdf_image_core.d.ts" */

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
    module_or_path = new URL("pdf_image_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("PDF image wasm allocation failed")
  return { ptr, size }
}

const ERROR_MESSAGES = {
  2: "Unsupported PDF image predictor.",
  3: "Could not decompress the PDF image.",
  4: "The PDF image data is truncated.",
  5: "This PDF image is larger than 50 megapixels.",
  6: "Invalid PDF image parameters.",
}

export function decode_pdf_image(contents, options) {
  if (wasm === null) throw new Error("PDF image wasm is not initialized")

  const input = contents instanceof Uint8Array ? contents : Uint8Array.from(contents)
  const {
    compressed = true,
    width,
    height,
    color = "gray",
    predictor = 1,
    colors,
    columns,
    bits = 8,
    palette,
  } = options
  const rgb = color === "rgb"
  const components = palette ? 1 : rgb ? 3 : 1
  const paletteLookup = palette?.lookup ?? new Uint8Array()
  const inputBuf = allocate(input.length)
  const paletteBuf = allocate(paletteLookup.length)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
    new Uint8Array(wasm.memory.buffer, paletteBuf.ptr, paletteLookup.length).set(paletteLookup)
    let capacity = Math.max(65536, width * height * 4)

    for (;;) {
      const out = allocate(capacity)

      try {
        const packed = wasm.decode_pdf_image(
          inputBuf.ptr,
          input.length,
          compressed ? 1 : 0,
          width,
          height,
          rgb ? 1 : 0,
          predictor,
          colors ?? components,
          columns ?? width,
          bits,
          palette ? 1 : 0,
          palette?.hival ?? 0,
          paletteBuf.ptr,
          paletteLookup.length,
          out.ptr,
          capacity,
        )
        const value = typeof packed === "bigint" ? packed : BigInt(packed)
        const status = Number(value >> 32n)
        const amount = Number(value & 0xffffffffn)

        if (status === 0) {
          return new Uint8Array(wasm.memory.buffer, out.ptr, amount).slice()
        }

        if (status === 1) {
          capacity = Math.max(amount, capacity * 2)
          continue
        }

        throw new Error(ERROR_MESSAGES[status] ?? "Could not decode the PDF image.")
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    }
  } finally {
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
    wasm.blood_free(paletteBuf.ptr, paletteBuf.size)
  }
}
