/* @ts-self-types="./background_removal_core.d.ts" */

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
    module_or_path = new URL("background_removal_core_bg.wasm", import.meta.url)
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

export function remove_background(data, width, height) {
  if (wasm === null) throw new Error("background removal wasm is not initialized")
  const input =
    data instanceof Uint8Array
      ? data
      : ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : Uint8Array.from(data)
  if (input.length === 0) return new Uint8ClampedArray(0)

  const inputPtr = wasm.blood_alloc(input.length, 1) >>> 0
  if (inputPtr === 0) throw new Error("background removal wasm allocation failed")
  const outputPtr = wasm.blood_alloc(input.length, 1) >>> 0
  if (outputPtr === 0) {
    wasm.blood_free(inputPtr, input.length)
    throw new Error("background removal wasm allocation failed")
  }

  try {
    new Uint8Array(wasm.memory.buffer, inputPtr, input.length).set(input)
    const length =
      wasm.remove_background(
        inputPtr,
        input.length,
        width,
        height,
        outputPtr,
        input.length,
      ) >>> 0
    if (length === 0) return new Uint8ClampedArray(0)
    return new Uint8ClampedArray(wasm.memory.buffer, outputPtr, length).slice()
  } finally {
    wasm.blood_free(inputPtr, input.length)
    wasm.blood_free(outputPtr, input.length)
  }
}
