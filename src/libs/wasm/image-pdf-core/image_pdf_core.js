/* @ts-self-types="./image_pdf_core.d.ts" */

const ERROR_MESSAGES = {
  2: "image metadata is incomplete",
  3: "image data is truncated",
  4: "image data has trailing bytes",
  5: "image has no pixels",
  6: "This image is larger than 50 megapixels.",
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

function allocate(bytes, alignment = 1) {
  const size = bytes === 0 ? 1 : bytes
  const ptr = wasm.blood_alloc(size, alignment) >>> 0
  if (ptr === 0) throw new Error("image PDF wasm allocation failed")
  return { ptr, size }
}

export function build_pdf(images, page_size) {
  if (wasm === null) throw new Error("image PDF wasm is not initialized")

  const count = images.length
  const total = images.reduce((sum, image) => sum + image.data.byteLength, 0)
  const pageSize = new TextEncoder().encode(page_size)
  // Put aligned u32 lengths first, then format bytes, page size and image bytes.
  const input = allocate(count * 5 + pageSize.length + total, 4)
  const formatsPtr = input.ptr + count * 4
  const pageSizePtr = formatsPtr + count
  const dataPtr = pageSizePtr + pageSize.length

  try {
    const lengths = new Uint32Array(wasm.memory.buffer, input.ptr, count)
    const formats = new Uint8Array(wasm.memory.buffer, formatsPtr, count)
    const data = new Uint8Array(wasm.memory.buffer, dataPtr, total)
    new Uint8Array(wasm.memory.buffer, pageSizePtr, pageSize.length).set(pageSize)
    let offset = 0
    let capacity = total + count * 1024 + 65536
    for (const [index, image] of images.entries()) {
      lengths[index] = image.data.byteLength
      formats[index] = image.format === "png" ? 0 : 1
      data.set(image.data, offset)
      offset += image.data.byteLength
      // JPEG streams are embedded verbatim. Only PNG re-encoding can expand them.
      if (image.format === "png") capacity += image.data.byteLength
    }

    for (;;) {
      const outputBuf = allocate(capacity)

      try {
        const packed = wasm.build_pdf(
          dataPtr,
          total,
          input.ptr,
          count,
          formatsPtr,
          count,
          pageSizePtr,
          pageSize.length,
          outputBuf.ptr,
          capacity,
        )
        const status = Number(packed >> 32n)
        const amount = Number(packed & 0xffffffffn)
        if (status === 0) return new Uint8Array(wasm.memory.buffer, outputBuf.ptr, amount).slice()
        if (status !== 1 || amount <= capacity) {
          throw new Error(ERROR_MESSAGES[status] ?? "Could not create the PDF.")
        }
        capacity = amount
      } finally {
        wasm.blood_free(outputBuf.ptr, outputBuf.size)
      }
    }
  } finally {
    wasm.blood_free(input.ptr, input.size)
  }
}
