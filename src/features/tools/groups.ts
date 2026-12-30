import { TOOLS, type ToolDefinition } from "./registry"

type Mode = readonly [path: NonNullable<ToolDefinition["to"]>, english: string, indonesian: string]

interface ToolGroup {
  title: string
  description: string
  indonesian: ToolDefinition["indonesian"]
  modes: readonly [Mode, Mode, ...Mode[]]
}

// The first mode opens from the directory. Specific searches can open any mode directly.
const groups: readonly ToolGroup[] = [
  {
    title: "QR & barcode",
    description: "Create QR codes and barcodes or read them from an image.",
    indonesian: {
      title: "QR & barcode",
      description: "Buat kode QR dan barcode atau baca dari gambar.",
    },
    modes: [
      ["/qr-code", "QR code", "Kode QR"],
      ["/barcode", "Barcode", "Barcode"],
    ],
  },
  {
    title: "Convert images",
    description: "Change image formats, trace an image to SVG or export SVG as PNG or WebP.",
    indonesian: {
      title: "Konversi gambar",
      description:
        "Ubah format gambar, buat SVG dari gambar, atau simpan SVG sebagai PNG atau WebP.",
    },
    modes: [
      ["/image/convert", "Photos & images", "Foto & gambar"],
      ["/image/svg-to-image", "SVG to PNG / WebP", "SVG ke PNG / WebP"],
    ],
  },
  {
    title: "Organize PDF",
    description: "Merge PDFs, reorder pages, rotate them or remove them.",
    indonesian: {
      title: "Atur PDF",
      description: "Gabungkan PDF, ubah urutan halaman, putar, atau hapus halaman.",
    },
    modes: [
      ["/pdf/merge", "Merge files", "Gabung file"],
      ["/pdf/reorganize", "Edit pages", "Atur halaman"],
    ],
  },
  {
    title: "Split & extract PDF",
    description: "Split a PDF into files or save selected pages as one PDF.",
    indonesian: {
      title: "Pisah & ekstrak PDF",
      description:
        "Pisahkan PDF menjadi beberapa file atau simpan halaman pilihan sebagai satu PDF.",
    },
    modes: [
      ["/pdf/split", "Split", "Pisah"],
      ["/pdf/extract", "Extract pages", "Ekstrak halaman"],
    ],
  },
  {
    title: "Convert PDF",
    description: "Export PDF text to Word, Excel or Markdown.",
    indonesian: {
      title: "Konversi PDF",
      description: "Ekspor teks PDF ke Word, Excel, atau Markdown.",
    },
    modes: [
      ["/pdf/to-word", "Word", "Word"],
      ["/pdf/to-excel", "Excel", "Excel"],
      ["/pdf/to-markdown", "Markdown", "Markdown"],
    ],
  },
  {
    title: "Office to PDF",
    description: "Save Word documents, Excel sheets or PowerPoint slides as PDFs.",
    indonesian: {
      title: "Office ke PDF",
      description: "Simpan dokumen Word, lembar Excel, atau slide PowerPoint sebagai PDF.",
    },
    modes: [
      ["/word/to-pdf", "Word", "Word"],
      ["/excel/to-pdf", "Excel", "Excel"],
      ["/powerpoint/to-pdf", "PowerPoint", "PowerPoint"],
    ],
  },
  {
    title: "Data converter",
    description: "Convert between CSV and Excel or between CSV and JSON.",
    indonesian: {
      title: "Konversi data",
      description: "Konversi dua arah antara CSV dan Excel atau CSV dan JSON.",
    },
    modes: [
      ["/csv-excel", "CSV ↔ Excel", "CSV ↔ Excel"],
      ["/json-csv", "JSON ↔ CSV", "JSON ↔ CSV"],
    ],
  },
  {
    title: "Convert Markdown",
    description: "Turn Markdown text or files into Word documents or PDFs.",
    indonesian: {
      title: "Konversi Markdown",
      description: "Ubah teks atau file Markdown menjadi dokumen Word atau PDF.",
    },
    modes: [
      ["/markdown/to-word", "Word", "Word"],
      ["/markdown/to-pdf", "PDF", "PDF"],
    ],
  },
  {
    title: "Video converter",
    description: "Extract MP3 audio or turn a video clip into a GIF.",
    indonesian: {
      title: "Konversi video",
      description: "Ekstrak audio MP3 atau ubah klip video menjadi GIF.",
    },
    modes: [
      ["/media/video-to-mp3", "MP3 audio", "Audio MP3"],
      ["/media/video-to-gif", "GIF", "GIF"],
    ],
  },
]

export const groupFor = (path: ToolDefinition["to"]) =>
  groups.find(({ modes }) => modes.some(([to]) => to === path))

export const directory = TOOLS.flatMap((tool): ToolDefinition[] => {
  if (tool.to === "/image/batch-compress") return []

  if (tool.to === "/image/compress") {
    return [
      {
        ...tool,
        title: "Compress images",
        description: "Shrink one image or compress up to 100 images into a ZIP.",
        indonesian: {
          title: "Kompres gambar",
          description: "Perkecil satu gambar atau kompres hingga 100 gambar dalam satu ZIP.",
        },
      },
    ]
  }

  const group = groupFor(tool.to)

  if (!group) return [tool]

  return group.modes[0][0] === tool.to ? [{ ...tool, ...group }] : []
})
