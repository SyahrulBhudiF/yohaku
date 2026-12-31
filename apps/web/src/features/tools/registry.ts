export type ToolCategory = "image" | "pdf" | "document" | "media"

// Enter and leave these tools with a document navigation so only OCR is isolated.
export const ISOLATED_OCR_PATHS = [
  "/pdf/to-markdown",
  "/pdf/to-word",
  "/pdf/to-excel",
  "/image/to-text",
] as const

export const isIsolatedOcrPath = (path: string | null | undefined) =>
  path !== null && path !== undefined && (ISOLATED_OCR_PATHS as readonly string[]).includes(path)

export interface ToolDefinition {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly indonesian: { readonly title: string; readonly description: string }
  readonly keywords?: readonly string[]
  readonly category: ToolCategory
  readonly to:
    | "/image/convert"
    | "/image/compress"
    | "/image/batch-compress"
    | "/image/resize"
    | "/image/favicon"
    | "/image/watermark"
    | "/image/remove-metadata"
    | "/image/to-pdf"
    | "/image/remove-background"
    | "/image/svg-to-image"
    | "/pdf/merge"
    | "/pdf/compress"
    | "/pdf/extract"
    | "/pdf/split"
    | "/pdf/reorganize"
    | "/pdf/protect"
    | "/pdf/to-image"
    | "/pdf/to-word"
    | "/pdf/to-excel"
    | "/pdf/sign"
    | "/pdf/annotate"
    | "/pdf/form-fill"
    | "/pdf/flatten-forms"
    | "/excel/to-pdf"
    | "/word/to-pdf"
    | "/markdown/to-word"
    | "/markdown/to-pdf"
    | "/word/to-markdown"
    | "/pdf/to-markdown"
    | "/powerpoint/to-pdf"
    | "/csv-excel"
    | "/json-csv"
    | "/media/video-to-mp3"
    | "/media/video-to-gif"
    | "/media/social-downloader"
    | "/qr-code"
    | "/barcode"
    | "/image/to-text"
    | null
}

/** Add new tools here. `to: null` renders a "coming soon" card. */
export const TOOLS: ReadonlyArray<ToolDefinition> = [
  {
    id: "qr-code",
    title: "QR code generator & reader",
    description: "Create downloadable QR codes or read a QR code from an image.",
    indonesian: {
      title: "Buat & baca kode QR",
      description: "Buat kode QR yang bisa diunduh atau baca kode QR dari gambar.",
    },
    keywords: ["scan", "scanner", "pindai", "baca", "read", "buat", "kode"],
    category: "image",
    to: "/qr-code",
  },
  {
    id: "barcode",
    title: "Barcode generator & reader",
    description: "Create Code 128, EAN-13 or UPC-A barcodes, or read one from an image.",
    indonesian: {
      title: "Buat & baca barcode",
      description: "Buat barcode Code 128, EAN-13, atau UPC-A, atau baca barcode dari gambar.",
    },
    keywords: ["scan", "scanner", "pindai", "baca", "read", "buat"],
    category: "image",
    to: "/barcode",
  },
  {
    id: "image-convert",
    title: "Convert image",
    description: "Convert HEIC, JPEG, PNG, WebP, AVIF, GIF and TIFF, or trace to SVG.",
    indonesian: {
      title: "Konversi gambar",
      description:
        "Ubah format HEIC, JPEG, PNG, WebP, AVIF, GIF, dan TIFF, atau ubah gambar menjadi SVG.",
    },
    category: "image",
    to: "/image/convert",
  },
  {
    id: "svg-to-image",
    title: "SVG to PNG / WebP",
    description: "Rasterize a self-contained SVG at a chosen width, with transparency.",
    indonesian: {
      title: "SVG ke PNG / WebP",
      description:
        "Ubah SVG tanpa referensi eksternal menjadi PNG atau WebP dengan lebar pilihan. Transparansi tetap terjaga.",
    },
    category: "image",
    to: "/image/svg-to-image",
  },
  {
    id: "image-compress",
    title: "Compress image",
    description: "Shrink file size and see how much you saved.",
    indonesian: {
      title: "Kompres gambar",
      description: "Perkecil ukuran file dan bandingkan ukuran sebelum dan sesudah kompresi.",
    },
    category: "image",
    to: "/image/compress",
  },
  {
    id: "image-batch-compress",
    title: "Batch compress images",
    description: "Compress up to 100 images with one setting and download a ZIP.",
    indonesian: {
      title: "Kompres banyak gambar",
      description:
        "Kompres hingga 100 gambar dengan pengaturan yang sama, lalu unduh hasilnya sebagai ZIP.",
    },
    keywords: ["banyak"],
    category: "image",
    to: "/image/batch-compress",
  },
  {
    id: "image-resize",
    title: "Resize & rotate image",
    description: "Change dimensions, crop, rotate, or flip an image without losing quality.",
    indonesian: {
      title: "Ubah ukuran & putar gambar",
      description: "Ubah dimensi, potong, putar, atau balik gambar tanpa mengurangi kualitas.",
    },
    keywords: ["ubah ukuran"],
    category: "image",
    to: "/image/resize",
  },
  {
    id: "image-to-text",
    title: "Image to text (OCR)",
    description: "Extract editable text from a screenshot or photo with local OCR.",
    indonesian: {
      title: "Gambar ke teks (OCR)",
      description:
        "Ambil teks yang bisa diedit dari tangkapan layar atau foto dengan OCR di perangkat Anda.",
    },
    category: "image",
    to: "/image/to-text",
  },
  {
    id: "favicon-generator",
    title: "Favicon & app icon generator",
    description: "Create favicon.ico, PNG app icons, a manifest, and a ZIP from one image.",
    indonesian: {
      title: "Buat favicon & ikon aplikasi",
      description:
        "Buat favicon.ico, ikon aplikasi PNG, dan manifes dari satu gambar, lalu unduh sebagai ZIP.",
    },
    keywords: ["buat", "ikon aplikasi"],
    category: "image",
    to: "/image/favicon",
  },
  {
    id: "image-watermark",
    title: "Image watermark",
    description: "Add text or a logo watermark, with position, opacity, rotation, and tiling.",
    indonesian: {
      title: "Tanda air pada gambar",
      description:
        "Tambahkan tanda air berupa teks atau logo. Atur posisi, opasitas, rotasi, dan pengulangan.",
    },
    keywords: ["tanda air pada"],
    category: "image",
    to: "/image/watermark",
  },
  {
    id: "image-metadata-cleaner",
    title: "Photo metadata cleaner",
    description: "Remove EXIF, GPS, and text metadata from JPEG and PNG images.",
    indonesian: {
      title: "Hapus metadata foto",
      description: "Hapus metadata EXIF, GPS, dan teks dari gambar JPEG dan PNG.",
    },
    keywords: ["hapus"],
    category: "image",
    to: "/image/remove-metadata",
  },
  {
    id: "image-to-pdf",
    title: "Image to PDF",
    description: "Convert HEIC and other images into one PDF, or make one PDF per image.",
    indonesian: {
      title: "Gambar ke PDF",
      description:
        "Gabungkan HEIC dan gambar lain ke dalam satu PDF, atau buat satu PDF per gambar.",
    },
    category: "image",
    to: "/image/to-pdf",
  },
  {
    id: "image-remove-background",
    title: "Remove background",
    description: "Cut out the subject and download a transparent PNG.",
    indonesian: {
      title: "Hapus latar belakang",
      description: "Pisahkan subjek dari latar belakang dan unduh PNG transparan.",
    },
    keywords: ["hapus latar belakang"],
    category: "image",
    to: "/image/remove-background",
  },
  {
    id: "pdf-merge",
    title: "Merge PDF",
    description: "Combine PDFs and reorder pages with drag and drop.",
    indonesian: {
      title: "Gabung PDF",
      description: "Gabungkan beberapa PDF dan seret halaman untuk mengubah urutannya.",
    },
    category: "pdf",
    to: "/pdf/merge",
  },
  {
    id: "pdf-compress",
    title: "Compress PDF",
    description:
      "Shrink PDFs by recompressing embedded images at a chosen quality, in your browser.",
    indonesian: {
      title: "Kompres PDF",
      description:
        "Perkecil PDF dengan mengompres ulang gambar di dalamnya pada kualitas pilihan Anda, di browser.",
    },
    category: "pdf",
    to: "/pdf/compress",
  },
  {
    id: "pdf-extract",
    title: "Extract PDF pages",
    description: "Keep selected pages and save them as a new PDF.",
    indonesian: {
      title: "Ekstrak halaman PDF",
      description: "Pilih halaman yang ingin disimpan, lalu unduh sebagai PDF baru.",
    },
    keywords: ["ekstrak halaman"],
    category: "pdf",
    to: "/pdf/extract",
  },
  {
    id: "pdf-split",
    title: "Split PDF",
    description: "Split by page ranges and download the results as a ZIP.",
    indonesian: {
      title: "Pisah PDF",
      description: "Pisahkan PDF berdasarkan rentang halaman dan unduh hasilnya sebagai ZIP.",
    },
    category: "pdf",
    to: "/pdf/split",
  },
  {
    id: "pdf-reorganize",
    title: "Reorganize PDF pages",
    description: "Drag pages to reorder, rotate, or remove them.",
    indonesian: {
      title: "Atur halaman PDF",
      description:
        "Seret halaman untuk mengubah urutannya. Anda juga bisa memutar atau menghapus halaman.",
    },
    keywords: ["atur halaman"],
    category: "pdf",
    to: "/pdf/reorganize",
  },
  {
    id: "pdf-protect",
    title: "Protect or unlock PDF",
    description: "Add or remove AES-256 password protection in your browser.",
    indonesian: {
      title: "Lindungi / buka kunci PDF",
      description: "Tambahkan atau hapus perlindungan kata sandi AES-256 di browser.",
    },
    keywords: ["lindungi", "buka kunci"],
    category: "pdf",
    to: "/pdf/protect",
  },
  {
    id: "pdf-to-image",
    title: "PDF to image",
    description: "Render every PDF page as a PNG, JPEG, WebP, AVIF, GIF or TIFF.",
    indonesian: {
      title: "PDF ke gambar",
      description: "Simpan halaman PDF sebagai PNG, JPEG, WebP, AVIF, GIF, atau TIFF.",
    },
    category: "pdf",
    to: "/pdf/to-image",
  },
  {
    id: "pdf-to-word",
    title: "PDF to Word",
    description: "Extract PDF text or scanned pages into an editable Word document.",
    indonesian: {
      title: "PDF ke Word",
      description:
        "Ambil teks PDF atau halaman hasil pindai menjadi dokumen Word yang bisa diedit.",
    },
    category: "pdf",
    to: "/pdf/to-word",
  },
  {
    id: "pdf-to-excel",
    title: "PDF to Excel",
    description:
      "Extract PDF text or scanned pages into worksheets, with columns inferred from layout.",
    indonesian: {
      title: "PDF ke Excel",
      description:
        "Ambil teks PDF atau halaman hasil pindai ke lembar kerja Excel. Kolom ditentukan berdasarkan tata letak teks.",
    },
    category: "pdf",
    to: "/pdf/to-excel",
  },
  {
    id: "pdf-sign",
    title: "Sign PDF",
    description: "Draw or upload signatures and place them on PDF pages.",
    indonesian: {
      title: "Tanda tangani PDF",
      description: "Gambar atau unggah tanda tangan, lalu letakkan di halaman PDF.",
    },
    keywords: ["tanda tangan", "tangani"],
    category: "pdf",
    to: "/pdf/sign",
  },
  {
    id: "pdf-annotate",
    title: "Page numbers & watermark",
    description: "Stamp page numbers or a text or logo watermark on selected pages.",
    indonesian: {
      title: "Nomor halaman & tanda air PDF",
      description:
        "Tambahkan nomor halaman atau tanda air berupa teks atau logo pada halaman pilihan.",
    },
    keywords: ["nomor halaman", "tanda air"],
    category: "pdf",
    to: "/pdf/annotate",
  },
  {
    id: "pdf-form-fill",
    title: "Fill PDF forms",
    description: "Fill interactive PDF text fields, checkboxes, radio buttons, and dropdowns.",
    indonesian: {
      title: "Isi formulir PDF",
      description: "Isi kolom teks, centang kotak, dan pilih opsi pada formulir PDF interaktif.",
    },
    keywords: [
      "fillable",
      "acroform",
      "form fields",
      "application",
      "fillable pdf",
      "isi formulir",
    ],
    category: "pdf",
    to: "/pdf/form-fill",
  },
  {
    id: "pdf-form-flatten",
    title: "Flatten PDF forms",
    description:
      "Make standard PDF form values static page content so they can no longer be edited as fields.",
    indonesian: {
      title: "Jadikan formulir PDF statis",
      description:
        "Ubah isian formulir PDF standar menjadi bagian halaman yang tidak bisa diedit lewat kolom formulir.",
    },
    keywords: [
      "acroform",
      "flatten acroform",
      "lock form fields",
      "make form non-fillable",
      "jadikan formulir statis",
    ],
    category: "pdf",
    to: "/pdf/flatten-forms",
  },
  {
    id: "excel-to-pdf",
    title: "Excel to PDF",
    description: "Turn every sheet into a clean, printable PDF table.",
    indonesian: {
      title: "Excel ke PDF",
      description: "Ubah setiap lembar kerja menjadi tabel PDF yang siap dicetak.",
    },
    category: "document",
    to: "/excel/to-pdf",
  },
  {
    id: "csv-excel",
    title: "CSV ↔ Excel",
    description: "Convert CSV to XLSX, or export one worksheet as CSV.",
    indonesian: {
      title: "CSV ↔ Excel",
      description: "Ubah CSV ke XLSX atau ekspor satu lembar kerja sebagai CSV.",
    },
    category: "document",
    to: "/csv-excel",
  },
  {
    id: "json-csv",
    title: "JSON ↔ CSV",
    description: "Convert a JSON array of objects to CSV, or turn CSV rows into JSON.",
    indonesian: {
      title: "JSON ↔ CSV",
      description: "Ubah array objek JSON ke CSV atau ubah baris CSV menjadi JSON.",
    },
    category: "document",
    to: "/json-csv",
  },
  {
    id: "word-to-pdf",
    title: "Word to PDF",
    description: "Render DOCX documents to PDF in your browser.",
    indonesian: {
      title: "Word ke PDF",
      description: "Ubah dokumen DOCX menjadi PDF langsung di browser.",
    },
    category: "document",
    to: "/word/to-pdf",
  },
  {
    id: "markdown-to-word",
    title: "Markdown to Word",
    description: "Convert Markdown text or .md files into editable DOCX documents in your browser.",
    indonesian: {
      title: "Markdown ke Word",
      description:
        "Ubah teks Markdown atau file .md menjadi dokumen DOCX yang bisa diedit, langsung di browser.",
    },
    category: "document",
    to: "/markdown/to-word",
  },
  {
    id: "markdown-to-pdf",
    title: "Markdown to PDF",
    description:
      "Turn Markdown text or .md files into paginated, searchable PDF documents locally.",
    indonesian: {
      title: "Markdown ke PDF",
      description:
        "Ubah teks Markdown atau file .md menjadi PDF dengan pembagian halaman dan teks yang bisa dicari.",
    },
    category: "document",
    to: "/markdown/to-pdf",
  },
  {
    id: "word-to-markdown",
    title: "Word to Markdown",
    description: "Extract headings, text, lists and simple tables from DOCX files into Markdown.",
    indonesian: {
      title: "Word ke Markdown",
      description: "Ambil judul, teks, daftar, dan tabel sederhana dari file DOCX ke Markdown.",
    },
    category: "document",
    to: "/word/to-markdown",
  },
  {
    id: "pdf-to-markdown",
    title: "PDF to Markdown",
    description: "Convert PDF pages to Markdown, including scanned pages with local OCR.",
    indonesian: {
      title: "PDF ke Markdown",
      description:
        "Ubah halaman PDF ke Markdown, termasuk halaman hasil pindaian dengan OCR di perangkat Anda.",
    },
    category: "pdf",
    to: "/pdf/to-markdown",
  },
  {
    id: "powerpoint-to-pdf",
    title: "PowerPoint to PDF",
    description: "Render PPTX slides to PDF, with text, shapes, images, and tables.",
    indonesian: {
      title: "PowerPoint ke PDF",
      description: "Ubah slide PPTX ke PDF, termasuk teks, bentuk, gambar, dan tabel.",
    },
    category: "document",
    to: "/powerpoint/to-pdf",
  },
  {
    id: "video-to-mp3",
    title: "Video to MP3",
    description: "Extract audio from a video and save it as an MP3 file.",
    indonesian: {
      title: "Video ke MP3",
      description: "Ambil audio dari video dan simpan sebagai file MP3.",
    },
    category: "media",
    to: "/media/video-to-mp3",
  },
  {
    id: "video-to-gif",
    title: "Video to GIF",
    description: "Turn a short video clip into an animated GIF in your browser.",
    indonesian: {
      title: "Video ke GIF",
      description: "Ubah klip video pendek menjadi GIF animasi langsung di browser.",
    },
    category: "media",
    to: "/media/video-to-gif",
  },
  {
    id: "social-media-downloader",
    title: "Instagram & Facebook downloader",
    description: "Download public Instagram or Facebook videos, or extract their audio.",
    indonesian: {
      title: "Unduh video Instagram & Facebook",
      description: "Unduh video publik dari Instagram atau Facebook, atau ambil audionya saja.",
    },
    keywords: ["unduh video"],
    category: "media",
    to: "/media/social-downloader",
  },
]
