import { describe, expect, it } from "vitest"

import { decodeTiffWasm, encodeTiffWasm } from "@/libs/utils/tiff-wasm"
import { initTiff } from "../../support/tiff"

initTiff()

describe("Blood TIFF codec", () => {
  it("round-trips RGBA pixels and alpha", async () => {
    const rgba = new Uint8ClampedArray(3 * 2 * 4)

    for (let index = 0; index < 6; index++) {
      rgba[index * 4] = (index * 37) & 255
      rgba[index * 4 + 1] = (index * 73) & 255
      rgba[index * 4 + 2] = (index * 111) & 255
      rgba[index * 4 + 3] = index % 2 === 0 ? 128 : 255
    }

    const encoded = await encodeTiffWasm(rgba, 3, 2)
    const decoded = await decodeTiffWasm(encoded)

    expect(encoded.subarray(0, 4)).toEqual(new Uint8Array([0x49, 0x49, 0x2a, 0x00]))
    expect(decoded).not.toBeNull()
    expect(decoded?.width).toBe(3)
    expect(decoded?.height).toBe(2)
    expect(Array.from(decoded!.rgba)).toEqual(Array.from(rgba))
  })

  it("returns null for invalid or truncated TIFF data", async () => {
    expect(await decodeTiffWasm(new Uint8Array([1, 2, 3]))).toBeNull()
    expect(await decodeTiffWasm(new Uint8Array([0x49, 0x49, 0x2a, 0x00]))).toBeNull()
  })
})
