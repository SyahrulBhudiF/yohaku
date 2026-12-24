/* @ts-self-types="./gif_core.d.ts" */

const ERROR_MESSAGES = {
  1: "GIF encoder has already finished.",
  2: "Frame RGBA byte length does not match GIF dimensions.",
  3: "GIF encoder has already finished.",
  4: "GIF output exceeded the maximum allowed size.",
  5: "GIF dimensions exceed the allowed size.",
  6: "Could not finalize GIF stream.",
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
    module_or_path = new URL("gif_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("GIF wasm allocation failed")
  return { ptr, size }
}

export class WasmGifEncoder {
  constructor(width, height, max_colors) {
    if (wasm === null) throw new Error("GIF wasm is not initialized")
    const handle = wasm.gif_encoder_new(width, height, max_colors)
    if (handle === 0n) throw new Error("GIF dimensions exceed the allowed size.")
    this.__handle = handle
    this.__width = width
    this.__height = height
    this.__finished = false
  }

  write_frame(rgba, delay_cs) {
    if (this.__handle === 0n) throw new Error("GIF encoder has already finished.")
    const input = rgba instanceof Uint8Array ? rgba : Uint8Array.from(rgba)
    const buf = allocate(input.length)

    try {
      new Uint8Array(wasm.memory.buffer, buf.ptr, input.length).set(input)
      const status =
        wasm.gif_encoder_write_frame(this.__handle, buf.ptr, input.length, delay_cs) >>> 0
      if (status !== 0) {
        throw new Error(ERROR_MESSAGES[status] ?? "Could not write GIF frame.")
      }
    } finally {
      wasm.blood_free(buf.ptr, buf.size)
    }
  }

  finish() {
    if (this.__handle === 0n || this.__finished) {
      throw new Error("GIF encoder has already finished.")
    }
    this.__finished = true
    const run = (capacity) => {
      const buf = allocate(capacity)
      let packed

      try {
        packed = wasm.gif_encoder_finish(this.__handle, buf.ptr, capacity)
      } catch (cause) {
        wasm.blood_free(buf.ptr, buf.size)
        throw cause
      }

      const value = typeof packed === "bigint" ? packed : BigInt(packed)
      const status = Number(value >> 32n)
      const amount = Number(value & 0xffffffffn)

      if (status === 0) {
        const result = new Uint8Array(wasm.memory.buffer, buf.ptr, amount).slice()
        wasm.blood_free(buf.ptr, buf.size)
        return { result }
      }

      wasm.blood_free(buf.ptr, buf.size)

      if (status === 1) return { needed: amount }

      throw new Error(ERROR_MESSAGES[status] ?? "Could not finalize GIF stream.")
    }

    let capacity = Math.max(65536, this.__width * this.__height * 2 + 1024)
    let outcome = run(capacity)

    if (outcome.needed !== undefined) {
      capacity = outcome.needed
      outcome = run(capacity)
    }

    if (outcome.result === undefined) {
      throw new Error("Could not finalize GIF stream.")
    }

    return outcome.result
  }

  free() {
    if (this.__handle !== 0n) {
      wasm.gif_encoder_free(this.__handle)
      this.__handle = 0n
    }
  }
}

if (Symbol.dispose) WasmGifEncoder.prototype[Symbol.dispose] = WasmGifEncoder.prototype.free
