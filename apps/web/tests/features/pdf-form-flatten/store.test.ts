import { afterEach, describe, expect, it, vi } from "vitest"

import { usePdfFormFlattenStore } from "@/features/pdf-form-flatten/store"

afterEach(() => {
  usePdfFormFlattenStore.getState().reset()
  vi.restoreAllMocks()
})

describe("PDF form flatten store", () => {
  it("clears the previous result and keeps the selected file", () => {
    const file = {
      id: "file-1",
      file: new File(["pdf"], "form.pdf", { type: "application/pdf" }),
      name: "form.pdf",
      size: 3,
    }
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:flattened")
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {})
    const store = usePdfFormFlattenStore.getState()

    store.setFile(file)
    store.setResult({
      blob: new Blob(["flattened"]),
      fileName: "form-flattened.pdf",
      inputBytes: 3,
      outputBytes: 9,
      fieldCount: 2,
      pageCount: 1,
    })

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(usePdfFormFlattenStore.getState().result?.url).toBe("blob:flattened")

    usePdfFormFlattenStore.getState().clearResult()

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:flattened")
    expect(usePdfFormFlattenStore.getState()).toMatchObject({ file, result: null })
  })
})
