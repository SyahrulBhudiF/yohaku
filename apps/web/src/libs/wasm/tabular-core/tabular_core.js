/* @ts-self-types="./tabular_core.d.ts" */

const ERROR_MESSAGES = {
  1: "This file is not valid UTF-8 text.",
  2: "CSV contains an unclosed quoted field.",
  3: "The CSV needs a header row.",
  4: "The CSV header repeats a column name.",
  5: "A CSV row has more columns than the header.",
  6: "This file is not valid JSON.",
  7: "JSON must be an array of objects.",
  8: "The JSON array is empty.",
  9: "Every item in the JSON array must be an object.",
  10: "The JSON objects have no fields.",
  11: "The JSON workbook shape is invalid.",
  12: "Could not read this workbook.",
  13: "This workbook has no worksheets.",
  14: "This worksheet could not be read.",
  15: "This file is too large.",
  16: "Could not package the workbook.",
  17: "This workbook has too many rows.",
  18: "This workbook has too many columns.",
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
    module_or_path = new URL("tabular_core_bg.wasm", import.meta.url)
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
  if (ptr === 0) throw new Error("Tabular wasm allocation failed")
  return { ptr, size }
}

function decodeError(status, amount, out, capacity) {
  if (status === 2 && amount > 0 && amount <= capacity) {
    return new Error(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, out.ptr, amount)))
  }
  if (status === 3) {
    return new Error(ERROR_MESSAGES[amount] ?? "Could not convert this table.")
  }
  return new Error("Could not convert this table.")
}

function callTextConversion(exportName, input) {
  if (wasm === null) throw new Error("Tabular wasm is not initialized")
  const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input)
  const inputBuf = allocate(bytes.length)
  const metaBuf = allocate(8, 4)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, bytes.length).set(bytes)
    let capacity = Math.max(65536, bytes.length * 2 + 1024)

    for (;;) {
      const out = allocate(capacity)

      try {
        const packed = wasm[exportName](
          inputBuf.ptr,
          bytes.length,
          out.ptr,
          capacity,
          metaBuf.ptr,
          2,
        )
        const value = typeof packed === "bigint" ? packed : BigInt(packed)
        const status = Number(value >> 32n)
        const amount = Number(value & 0xffffffffn)

        if (status === 0) {
          const content = new Uint8Array(wasm.memory.buffer, out.ptr, amount).slice()
          const meta = new Uint32Array(wasm.memory.buffer, metaBuf.ptr, 2)

          return { content, rows: meta[0] >>> 0, columns: meta[1] >>> 0 }
        }

        if (status === 1) {
          capacity = Math.max(amount, capacity * 2)
          continue
        }

        throw decodeError(status, amount, out, capacity)
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    }
  } finally {
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
    wasm.blood_free(metaBuf.ptr, metaBuf.size)
  }
}

function callBytesConversion(exportName, input, extra = null) {
  if (wasm === null) throw new Error("Tabular wasm is not initialized")
  const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input)
  const inputBuf = allocate(bytes.length)
  const extraBytes = extra === null ? null : extra instanceof Uint8Array ? extra : Uint8Array.from(extra)
  const extraBuf = extraBytes === null ? null : allocate(extraBytes.length)

  try {
    new Uint8Array(wasm.memory.buffer, inputBuf.ptr, bytes.length).set(bytes)
    if (extraBytes !== null && extraBuf !== null) {
      new Uint8Array(wasm.memory.buffer, extraBuf.ptr, extraBytes.length).set(extraBytes)
    }
    let capacity = Math.max(65536, bytes.length * 2 + 1024)

    for (;;) {
      const out = allocate(capacity)

      try {
        const packed =
          extraBytes !== null && extraBuf !== null
            ? wasm[exportName](
                inputBuf.ptr,
                bytes.length,
                extraBuf.ptr,
                extraBytes.length,
                out.ptr,
                capacity,
              )
            : wasm[exportName](inputBuf.ptr, bytes.length, out.ptr, capacity)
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

        throw decodeError(status, amount, out, capacity)
      } finally {
        wasm.blood_free(out.ptr, out.size)
      }
    }
  } finally {
    wasm.blood_free(inputBuf.ptr, inputBuf.size)
    if (extraBuf !== null) wasm.blood_free(extraBuf.ptr, extraBuf.size)
  }
}

export function convert_csv_to_json(input) {
  return callTextConversion("tabular_csv_to_json", input)
}

export function convert_json_to_csv(input) {
  return callTextConversion("tabular_json_to_csv", input)
}

export function convert_csv_to_xlsx(input, sheetName = new Uint8Array()) {
  return callBytesConversion("tabular_csv_to_xlsx", input, sheetName)
}

export function convert_json_to_xlsx(input) {
  return callBytesConversion("tabular_json_to_xlsx", input)
}

function readHandleBytes(invoke) {
  let capacity = 65536

  for (;;) {
    const out = allocate(capacity)

    try {
      const packed = invoke(out.ptr, capacity)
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

      throw decodeError(status, amount, out, capacity)
    } finally {
      wasm.blood_free(out.ptr, out.size)
    }
  }
}

export class WasmXlsxBook {
  constructor(bytes) {
    if (wasm === null) throw new Error("Tabular wasm is not initialized")
    const input = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)
    const inputBuf = allocate(input.length)
    let handle = 0n

    try {
      new Uint8Array(wasm.memory.buffer, inputBuf.ptr, input.length).set(input)
      handle = wasm.tabular_xlsx_open(inputBuf.ptr, input.length)
    } finally {
      wasm.blood_free(inputBuf.ptr, inputBuf.size)
    }

    if (handle === 0n) throw new Error("Could not read this workbook.")

    this.__handle = handle
    this.sheetCount = wasm.tabular_xlsx_sheet_count(handle) >>> 0
  }

  sheetName(index) {
    if (this.__handle === 0n) throw new Error("This workbook has been closed.")
    const bytes = readHandleBytes((ptr, capacity) =>
      wasm.tabular_xlsx_sheet_name(this.__handle, index, ptr, capacity),
    )

    return new TextDecoder().decode(bytes)
  }

  sheetCsv(index) {
    if (this.__handle === 0n) throw new Error("This workbook has been closed.")
    const bytes = readHandleBytes((ptr, capacity) =>
      wasm.tabular_xlsx_sheet_csv(this.__handle, index, ptr, capacity),
    )

    return new TextDecoder().decode(bytes)
  }

  free() {
    if (this.__handle !== 0n) {
      wasm.tabular_xlsx_free(this.__handle)
      this.__handle = 0n
    }
  }
}

if (Symbol.dispose) WasmXlsxBook.prototype[Symbol.dispose] = WasmXlsxBook.prototype.free
