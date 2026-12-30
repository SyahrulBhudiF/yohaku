import { describe, expect, it } from "vitest"

import { fileBaseName, uniqueFileName } from "@/libs/utils/file"

describe("fileBaseName", () => {
  it("drops only the final extension and uses the fallback when empty", () => {
    expect(fileBaseName("report.final.pdf", "pdf")).toBe("report.final")
    expect(fileBaseName("scan", "image")).toBe("scan")
    expect(fileBaseName(".png", "image")).toBe("image")
  })
})

describe("uniqueFileName", () => {
  it("adds a suffix before the final extension and matches names case-insensitively", () => {
    const used = new Set<string>()

    expect(uniqueFileName("Photo.PNG", used)).toBe("Photo.PNG")
    expect(uniqueFileName("photo.png", used)).toBe("photo-2.png")
    expect(uniqueFileName("archive.tar.gz", used)).toBe("archive.tar.gz")
    expect(uniqueFileName("ARCHIVE.TAR.GZ", used)).toBe("ARCHIVE.TAR-2.GZ")
    expect(uniqueFileName("PHOTO.PNG", used)).toBe("PHOTO-3.PNG")
  })
})
