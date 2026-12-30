/* @ts-self-types="./tiff_core.d.ts" */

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
    module_or_path = new URL("tiff_core_bg.wasm", import.meta.url)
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

function allocate(bytes, alignment = 1) {
  const size = bytes === 0 ? 1 : bytes
  const ptr = wasm.blood_alloc(size, alignment) >>> 0
  if (ptr === 0) throw new Error("TIFF wasm allocation failed")
  return { ptr, size }
}

export function tiff_encode(rgba, width, height) {
  if (wasm === null) throw new Error("TIFF wasm is not initialized")
  const input = rgba instanceof Uint8Array ? rgba : Uint8Array.from(rgba)
  const inputBuf = allocate(input.length)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
    let capacity = 166 + width * height * 4

    for (;;) {
      const out = allocate(capacity)

      try {
        const packed = wasm.tiff_encode(
          inputBuf.ptr,
          input.length,
          width,
          height,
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

        if (status === 2) throw new Error("Invalid TIFF dimensions.")
        if (status === 3) throw new Error("This image is too large for TIFF.")
        throw new Error("Image data does not match the TIFF dimensions.")
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    }
  } finally {
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
  }
}

export function tiff_decode(bytes) {
  if (wasm === null) throw new Error("TIFF wasm is not initialized")
  const input = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
  const inputBuf = allocate(input.length)
  const metaBuf = allocate(8, 4)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
    const valid = wasm.tiff_info(inputBuf.ptr, input.length, metaBuf.ptr, 2)

    if (valid === 0) {
      return null
    }

    const meta = new Uint32Array(wasm.memory.buffer, metaBuf.ptr, 2)
    const width = meta[0] >>> 0
    const height = meta[1] >>> 0
    let capacity = width * height * 4

    for (;;) {
      const out = allocate(capacity)

      try {
        const packed = wasm.tiff_decode(inputBuf.ptr, input.length, out.ptr, capacity)
        const value = typeof packed === "bigint" ? packed : BigInt(packed)
        const status = Number(value >> 32n)
        const amount = Number(value & 0xffffffffn)

        if (status === 0) {
          return {
            width,
            height,
            rgba: new Uint8Array(wasm.memory.buffer, out.ptr, amount).slice(),
          }
        }

        if (status === 1) {
          capacity = Math.max(amount, capacity * 2)
          continue
        }

        return null
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    }
  } finally {
    wasm.blood_free(metaBuf.ptr, metaBuf.size)
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
  }
}
