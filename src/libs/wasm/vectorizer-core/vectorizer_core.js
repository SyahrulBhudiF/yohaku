/* @ts-self-types="./vectorizer_core.d.ts" */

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
    module_or_path = new URL("vectorizer_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("Vectorizer wasm allocation failed")
  return { ptr, size }
}

export function vectorize_image(rgba, width, height, preset) {
  if (wasm === null) throw new Error("Vectorizer wasm is not initialized")
  const input = rgba instanceof Uint8Array ? rgba : Uint8Array.from(rgba)
  const inputBuf = allocate(input.length + 8)
  const result = inputBuf.ptr + input.length

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
    const packed = wasm.vectorize_image(inputBuf.ptr, input.length, width, height, preset, result, 8)
    const status = Number(packed >> 32n)
    if (status === 2) throw new Error("Invalid image dimensions.")
    if (status === 3) throw new Error("Image data does not match the image dimensions.")
    if (status === 4) throw new Error("Unsupported vector preset.")
    if (status !== 0) throw new Error("This image is too large to trace.")

    const handle = new DataView(wasm.memory.buffer).getBigUint64(result, true)
    try {
      const out = allocate(Number(packed))
      try {
        if (wasm.vectorizer_copy(handle, out.ptr, out.size) !== 0) {
          throw new Error("Vectorizer wasm copy failed")
        }
        return new Uint8Array(wasm.memory.buffer, out.ptr, out.size).slice()
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    } finally {
      wasm.vectorizer_free(handle)
    }
  } finally {
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
  }
}
