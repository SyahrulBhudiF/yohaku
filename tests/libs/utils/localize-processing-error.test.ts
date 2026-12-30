import { describe, expect, it } from "vitest"

import { localizeProcessingError } from "@/libs/utils/localize-processing-error"

describe("localizeProcessingError", () => {
  it.each([
    ["This file is not valid JSON.", "File ini bukan JSON yang valid."],
    [
      "Page 17 is too large at 300 DPI. Try a lower resolution.",
      "Halaman 17 terlalu besar pada 300 DPI. Turunkan resolusinya.",
    ],
    [
      'The CSV header repeats "City: North".',
      'Judul kolom "City: North" muncul lebih dari sekali dalam CSV.',
    ],
    ["Images can be at most 12.5 MB each.", "Ukuran gambar maksimal 12.5 MB per file."],
    [
      "Use an image under 50 megapixels for background removal.",
      "Gunakan gambar di bawah 50 megapiksel untuk menghapus latar.",
    ],
    [
      "Use an image under 50 megapixels for SVG tracing.",
      "Gunakan gambar di bawah 50 megapiksel untuk membuat vektor SVG.",
    ],
    [
      "This video is larger than Yohaku's 1000 MB download limit.",
      "Ukuran video melebihi batas unduhan Yohaku, yaitu 1000 MB.",
    ],
    [
      "Use a password between 8 and 256 characters.",
      "Gunakan kata sandi sepanjang 8 hingga 256 karakter.",
    ],
    [
      "Keep Code 128 values under 256 characters.",
      "Gunakan kurang dari 256 karakter untuk Code 128.",
    ],
    ["Could not read holiday photo.png.", "File holiday photo.png tidak bisa dibaca."],
    ["scan.png is not a readable image.", "scan.png bukan gambar yang bisa dibaca."],
  ])("translates %s without losing details", (message, translated) => {
    expect(localizeProcessingError(message, "id")).toBe(translated)
    expect(localizeProcessingError(message, "en")).toBe(message)
  })

  it("keeps unknown diagnostics intact in English and displays a fallback in Indonesian", () => {
    const message = "WASM runtime: invalid memory access at byte 42"

    expect(localizeProcessingError(message, "en")).toBe(message)
    expect(localizeProcessingError(message, "id")).toBe(
      "Pemrosesan gagal. Periksa file atau pengaturan, lalu coba lagi.",
    )
  })
})
