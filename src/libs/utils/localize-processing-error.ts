// These messages cross worker and API boundaries as strings. Keep the original
// text on the error, and translate only the copy shown by the UI.
const translations = new Map<string, string>([
  ["Choose a PDF file.", "Pilih file PDF."],
  ["Choose a JSON file.", "Pilih file JSON."],
  ["Choose a CSV file.", "Pilih file CSV."],
  ["Choose an SVG file.", "Pilih file SVG."],
  ["Choose a video file.", "Pilih file video."],
  ["Choose a video or audio file.", "Pilih file video atau audio."],
  ["Choose a .docx Word document.", "Pilih dokumen Word berformat .docx."],
  ["Choose a .pptx PowerPoint presentation.", "Pilih presentasi PowerPoint berformat .pptx."],
  ["Choose a .md or .markdown file.", "Pilih file .md atau .markdown."],
  ["Choose an .xlsx or .xlsm workbook.", "Pilih file Excel berformat .xlsx atau .xlsm."],
  ["Choose an XLSX or XLS workbook.", "Pilih file Excel berformat XLSX atau XLS."],
  [
    "Choose a readable PNG, JPEG, WebP, AVIF, HEIC, GIF, or TIFF.",
    "Pilih gambar PNG, JPEG, WebP, AVIF, HEIC, GIF, atau TIFF yang bisa dibuka.",
  ],
  [
    "Choose a readable PNG, JPEG, WebP, or AVIF image.",
    "Pilih gambar PNG, JPEG, WebP, atau AVIF yang bisa dibuka.",
  ],
  [
    "Choose a PNG, JPEG, WebP, AVIF, or GIF image.",
    "Pilih gambar PNG, JPEG, WebP, AVIF, atau GIF.",
  ],
  ["Choose an image file to read.", "Pilih gambar untuk dibaca."],
  ["Choose an image file to scan.", "Pilih gambar untuk dipindai."],
  ["Choose a logo image.", "Pilih gambar logo."],
  ["Use a JPEG or PNG image.", "Gunakan gambar JPEG atau PNG."],
  ["Use a PNG, JPEG, or WebP image.", "Gunakan gambar PNG, JPEG, atau WebP."],
  ["Choose a PNG or JPEG watermark image.", "Pilih gambar watermark berformat PNG atau JPEG."],
  ["Use a PNG or JPEG watermark image.", "Gunakan gambar watermark berformat PNG atau JPEG."],
  ["Use a PNG, JPEG, or WebP logo.", "Gunakan logo berformat PNG, JPEG, atau WebP."],
  ["This PDF is empty.", "File PDF ini kosong."],
  ["This image is empty.", "File gambar ini kosong."],
  ["This presentation is empty.", "File presentasi ini kosong."],
  ["This PDF has no pages.", "PDF ini tidak memiliki halaman."],
  ["This PDF is password-protected. Unlock it first.", "Buka kunci PDF ini sebelum melanjutkan."],
  [
    "This PDF is password-protected. Enter its password to continue.",
    "PDF ini dilindungi kata sandi. Masukkan kata sandinya untuk melanjutkan.",
  ],
  [
    "Compress password-protected PDFs individually.",
    "Kompres PDF yang dilindungi kata sandi satu per satu.",
  ],
  ["That password did not open the PDF.", "Kata sandi itu tidak bisa membuka PDF."],
  ["The passwords do not match.", "Kedua kata sandi tidak sama."],
  ["Could not read this PDF.", "PDF ini tidak bisa dibaca."],
  ["Could not open this PDF.", "PDF ini tidak bisa dibuka."],
  ["This file is not a readable PDF.", "File ini bukan PDF yang bisa dibaca."],
  [
    "This PDF could not be processed. It may be damaged or unsupported.",
    "PDF ini tidak bisa diproses. Filenya mungkin rusak atau tidak didukung.",
  ],
  ["Could not remove password protection from this PDF.", "Kata sandi PDF ini tidak bisa dihapus."],
  [
    "Could not protect this PDF. It may already be password-protected or unsupported.",
    "PDF ini tidak bisa dilindungi. Periksa apakah PDF sudah dikunci atau tidak didukung.",
  ],
  [
    "Could not flatten this PDF. Check that it is a valid, supported form.",
    "Formulir PDF ini tidak bisa diratakan. Pastikan file valid dan jenis formulirnya didukung.",
  ],
  [
    "No interactive form fields were found in this PDF.",
    "PDF ini tidak memiliki kolom formulir interaktif.",
  ],
  ["This PDF form exceeds the supported limits.", "Formulir PDF ini melebihi batas yang didukung."],
  ["The form values do not match this PDF.", "Isian formulir tidak cocok dengan PDF ini."],
  [
    "The form contains too many or invalid values.",
    "Terlalu banyak isian formulir, atau ada isian yang tidak valid.",
  ],
  ["A selected PDF is missing.", "Salah satu PDF yang dipilih tidak ditemukan."],
  ["Only PDF files can be merged.", "Hanya file PDF yang bisa digabungkan."],
  ["Could not unlock this PDF.", "PDF ini tidak bisa dibuka dengan kata sandi tersebut."],
  ["Add at least one page range.", "Tambahkan minimal satu rentang halaman."],
  ["Add at least one page to merge.", "Tambahkan minimal satu halaman untuk digabungkan."],
  ["Choose at least one page to extract.", "Pilih minimal satu halaman untuk diekstrak."],
  ["Choose at least one page.", "Pilih minimal satu halaman."],
  ["Enter at least one page or range.", "Masukkan minimal satu nomor atau rentang halaman."],
  [
    "Each range must start before it ends.",
    "Pada setiap rentang, halaman awal harus sebelum halaman akhir.",
  ],
  ["Keep at least one PDF page.", "Sisakan minimal satu halaman PDF."],
  [
    "No pages are left after skipping the first page.",
    "Tidak ada halaman tersisa setelah halaman pertama dilewati.",
  ],
  [
    "The page order contains an invalid or repeated page.",
    "Urutan halaman memuat nomor yang tidak valid atau berulang.",
  ],
  ["Could not read this image.", "Gambar ini tidak bisa dibaca."],
  ["This image could not be read.", "Gambar ini tidak bisa dibaca."],
  ["Could not read this image in this browser.", "Browser ini tidak bisa membaca gambar tersebut."],
  [
    "Could not read this image. Try a PNG, JPEG, or WebP.",
    "Gambar ini tidak bisa dibaca. Coba gunakan PNG, JPEG, atau WebP.",
  ],
  ["The file is not a readable image.", "File ini bukan gambar yang bisa dibaca."],
  ["Add at least one image.", "Tambahkan minimal satu gambar."],
  ["Choose valid image output settings.", "Periksa pengaturan gambar keluaran."],
  ["Choose valid watermark settings.", "Periksa pengaturan watermark."],
  ["Enter watermark text.", "Masukkan teks watermark."],
  ["Could not read the watermark image.", "Gambar watermark tidak bisa dibaca."],
  ["This file is not a valid SVG image.", "File ini bukan gambar SVG yang valid."],
  [
    "This SVG references an external file. Save a self-contained SVG and try again.",
    "SVG ini merujuk file lain. Gunakan SVG yang menyimpan semua asetnya di dalam file.",
  ],
  ["Could not read this SVG.", "File SVG ini tidak bisa dibaca."],
  ["Could not convert this SVG.", "File SVG ini tidak bisa dikonversi."],
  ["Could not render this SVG.", "File SVG ini tidak bisa ditampilkan."],
  [
    "Could not start OCR. Check your connection and retry.",
    "OCR tidak bisa dimulai. Periksa koneksi internet lalu coba lagi.",
  ],
  ["Could not recognize text on these pages.", "Teks pada halaman ini tidak bisa dikenali."],
  ["Enter some text or a URL.", "Masukkan teks atau URL."],
  ["Enter a value to encode.", "Masukkan nilai yang ingin dijadikan barcode."],
  ["Could not read this QR code.", "Kode QR ini tidak bisa dibaca."],
  ["Could not read this barcode.", "Barcode ini tidak bisa dibaca."],
  [
    "Could not create a QR code. Try shorter text or a URL.",
    "Kode QR tidak bisa dibuat. Coba teks yang lebih pendek atau gunakan URL.",
  ],
  [
    "Could not create this barcode. Check the value and try again.",
    "Barcode tidak bisa dibuat. Periksa nilai yang dimasukkan lalu coba lagi.",
  ],
  [
    "Code 128 supports printable ASCII text only.",
    "Code 128 hanya mendukung karakter ASCII yang bisa dicetak.",
  ],
  [
    "EAN-13 uses 12 digits; the 13th check digit is added automatically.",
    "Masukkan 12 digit untuk EAN-13. Digit pemeriksa ke-13 ditambahkan otomatis.",
  ],
  [
    "UPC-A uses 11 digits; the 12th check digit is added automatically.",
    "Masukkan 11 digit untuk UPC-A. Digit pemeriksa ke-12 ditambahkan otomatis.",
  ],
  ["This file is not valid JSON.", "File ini bukan JSON yang valid."],
  ["JSON must be an array of objects.", "JSON harus berupa array berisi objek."],
  [
    "Every item in the JSON array must be an object.",
    "Setiap item dalam array JSON harus berupa objek.",
  ],
  ["The JSON array is empty.", "Array JSON kosong."],
  ["The JSON objects have no fields.", "Objek JSON tidak memiliki properti."],
  ["The CSV needs a header row.", "CSV harus memiliki baris judul kolom."],
  [
    "CSV contains an unclosed quoted field.",
    "Ada kolom CSV dengan tanda kutip yang belum ditutup.",
  ],
  ["This workbook has no worksheets.", "File Excel ini tidak memiliki lembar kerja."],
  ["This worksheet could not be read.", "Lembar kerja ini tidak bisa dibaca."],
  ["Could not read the sheet names.", "Nama lembar kerja tidak bisa dibaca."],
  ["Could not read this workbook.", "File Excel ini tidak bisa dibaca."],
  ["Could not read this presentation.", "Presentasi ini tidak bisa dibaca."],
  [
    "Could not read this Word document. Check that it is a valid .docx file.",
    "Dokumen Word ini tidak bisa dibaca. Pastikan file .docx valid.",
  ],
  ["Could not read this Markdown file.", "File Markdown ini tidak bisa dibaca."],
  ["Enter Markdown text to convert.", "Masukkan teks Markdown untuk dikonversi."],
  ["Enter valid Markdown text to convert.", "Masukkan teks Markdown yang valid."],
  [
    "Only YouTube, Instagram, and Facebook links are supported.",
    "Hanya tautan YouTube, Instagram, dan Facebook yang didukung.",
  ],
  ["That link is not a valid URL.", "URL tidak valid."],
  [
    "Paste a YouTube, Instagram, or Facebook video link.",
    "Tempel tautan video YouTube, Instagram, atau Facebook.",
  ],
  [
    "Use a public HTTPS link from YouTube, Instagram, or Facebook.",
    "Gunakan tautan HTTPS publik dari YouTube, Instagram, atau Facebook.",
  ],
  [
    "Use a direct YouTube video or Shorts link, not a playlist.",
    "Gunakan tautan langsung ke video YouTube atau Shorts, bukan playlist.",
  ],
  [
    "Use a public Instagram post or Reel link.",
    "Gunakan tautan ke postingan atau Reel Instagram yang publik.",
  ],
  [
    "Use a direct Facebook video, Reel, or share link.",
    "Gunakan tautan langsung ke video, Reel, atau tautan berbagi Facebook.",
  ],
  [
    "Use a direct Facebook video or Reel link.",
    "Gunakan tautan langsung ke video atau Reel Facebook.",
  ],
  [
    "Too many requests. Wait a minute and try again.",
    "Terlalu banyak permintaan. Tunggu satu menit lalu coba lagi.",
  ],
  [
    "This video is private, restricted, or no longer available publicly.",
    "Video ini privat, dibatasi, atau sudah tidak tersedia untuk umum.",
  ],
  [
    "This post does not contain a downloadable video.",
    "Postingan ini tidak memiliki video yang bisa diunduh.",
  ],
  [
    "Could not connect to the media download service. Try again in a moment.",
    "Layanan unduhan tidak bisa dihubungi. Coba lagi sebentar lagi.",
  ],
  [
    "The video download was interrupted. Check your connection and try again.",
    "Unduhan video terputus. Periksa koneksi lalu coba lagi.",
  ],
  [
    "The audio download was interrupted. Check your connection and try again.",
    "Unduhan audio terputus. Periksa koneksi lalu coba lagi.",
  ],
  [
    "This file has no audio track to convert.",
    "File ini tidak memiliki trek audio untuk dikonversi.",
  ],
  [
    "This file uses an audio codec your browser cannot decode. Try an MP4 or WebM video with AAC or Opus audio.",
    "Browser ini tidak mendukung codec audio tersebut. Coba video MP4 atau WebM dengan audio AAC atau Opus.",
  ],
  [
    "This video format or codec cannot be decoded by your browser. Try an MP4 or WebM video.",
    "Browser ini tidak mendukung format atau codec video tersebut. Coba video MP4 atau WebM.",
  ],
  [
    "The selected range is outside the video. Choose a start time before the video ends.",
    "Rentang berada di luar durasi video. Pilih waktu mulai sebelum video berakhir.",
  ],
  [
    "This GIF would use too much memory. Try a shorter clip or a smaller output width.",
    "GIF ini membutuhkan terlalu banyak memori. Pendekkan klip atau kurangi lebar keluaran.",
  ],
  ["Could not create the ZIP.", "File ZIP tidak bisa dibuat."],
  ["Could not create the ZIP archive.", "File ZIP tidak bisa dibuat."],
  [
    "Could not read a converted file for the ZIP.",
    "Salah satu hasil tidak bisa dibaca untuk dimasukkan ke ZIP.",
  ],
  ["Could not read this file.", "File ini tidak bisa dibaca."],
  ["Could not prepare the result.", "Hasil tidak bisa disiapkan untuk diunduh."],
])

const limits = new Map<string, string>([
  ["PDFs", "PDF"],
  ["Images", "gambar"],
  ["Logos", "logo"],
  ["Presentations", "presentasi"],
  ["Workbooks", "file Excel"],
  ["Watermark images", "gambar watermark"],
  ["The combined images", "gabungan gambar"],
  ["The combined PDFs", "gabungan PDF"],
  ["Markdown files", "file Markdown"],
  ["Markdown input", "teks Markdown"],
])

export function localizeProcessingError(message: string, locale: "en" | "id"): string {
  if (locale === "en") return message

  const translated = translations.get(message)

  if (translated !== undefined) return translated

  const size = /^(.+) can be (?:at most|up to) (\d+(?:\.\d+)?) MB( each)?\.$/.exec(message)
  const subject = size && limits.get(size[1]!)

  if (size && subject)
    return `Ukuran ${subject} maksimal ${size[2]} MB${size[3] ? " per file" : ""}.`

  const downloadLimit = /^This video is larger than Yohaku's (\d+) MB download limit\.$/.exec(
    message,
  )

  if (downloadLimit)
    return `Ukuran video melebihi batas unduhan Yohaku, yaitu ${downloadLimit[1]} MB.`

  const passwordRange = /^Use a password between (\d+) and (\d+) characters\.$/.exec(message)

  if (passwordRange)
    return `Gunakan kata sandi sepanjang ${passwordRange[1]} hingga ${passwordRange[2]} karakter.`

  const passwordMax = /^Enter a password up to (\d+) characters long\.$/.exec(message)

  if (passwordMax) return `Masukkan kata sandi dengan panjang maksimal ${passwordMax[1]} karakter.`

  const barcodeChars = /^Keep Code 128 values under (\d+) characters\.$/.exec(message)

  if (barcodeChars) return `Gunakan kurang dari ${barcodeChars[1]} karakter untuk Code 128.`

  const count = /^Choose 2 to (\d+) files\.$/.exec(message)

  if (count) return `Pilih 2 hingga ${count[1]} file.`

  const batchSize = /^Select at most (\d+) MB per batch\.$/.exec(message)

  if (batchSize) return `Ukuran total file maksimal ${batchSize[1]} MB per batch.`

  const pageLimit = /^PDFs can have at most ([\d,]+) pages\.$/.exec(message)

  if (pageLimit) return `PDF maksimal ${pageLimit[1]!.replaceAll(",", ".")} halaman.`

  const pageRange = /^Ranges must use page numbers from 1 to (\d+)\.$/.exec(message)

  if (pageRange) return `Gunakan nomor halaman 1 hingga ${pageRange[1]} pada rentang.`

  const invalidRange = /^"([\s\S]*)" is not a page number or range\.$/.exec(message)

  if (invalidRange) return `"${invalidRange[1]}" bukan nomor atau rentang halaman.`

  const splitLimit = /^A split can create at most (\d+) files\.$/.exec(message)

  if (splitLimit) return `Pemisahan bisa menghasilkan maksimal ${splitLimit[1]} file.`

  const pagesPerFile = /^Pages per file must be between 1 and (\d+)\.$/.exec(message)

  if (pagesPerFile) return `Jumlah halaman per file harus antara 1 dan ${pagesPerFile[1]}.`

  const renderLimit =
    /^(?:Choose at most|PDF to image supports at most) (\d+) pages per run\.$/.exec(message)

  if (renderLimit) return `Pilih maksimal ${renderLimit[1]} halaman per proses.`

  const renderSize = /^Page (\d+) is too large at (\d+) DPI\. Try a lower resolution\.$/.exec(
    message,
  )

  if (renderSize)
    return `Halaman ${renderSize[1]} terlalu besar pada ${renderSize[2]} DPI. Turunkan resolusinya.`

  const pixels = /^(Use an image|Keep the output) under (\d+) megapixels\.$/.exec(message)

  if (pixels)
    return `Ukuran gambar ${pixels[1] === "Use an image" ? "masukan" : "keluaran"} harus di bawah ${pixels[2]} megapiksel.`

  const backgroundPixels = /^Use an image under (\d+) megapixels for background removal\.$/.exec(
    message,
  )

  if (backgroundPixels)
    return `Gunakan gambar di bawah ${backgroundPixels[1]} megapiksel untuk menghapus latar.`

  const tracingPixels = /^Use an image under (\d+) megapixels for SVG tracing\.$/.exec(message)

  if (tracingPixels)
    return `Gunakan gambar di bawah ${tracingPixels[1]} megapiksel untuk membuat vektor SVG.`

  const checkDigit =
    /^The check digit should be (\d)\. Remove it and let the tool add it, or correct it\.$/.exec(
      message,
    )

  if (checkDigit)
    return `Digit pemeriksa seharusnya ${checkDigit[1]}. Perbaiki digit itu atau hapus agar alat menambahkannya otomatis.`

  const gifLimits =
    /^Choose an end time after the start time, within a (\d+)-second clip and (\d+) frames\.$/.exec(
      message,
    )

  if (gifLimits)
    return `Pilih waktu selesai setelah waktu mulai. Batas klip: ${gifLimits[1]} detik dan ${gifLimits[2]} frame.`

  const gifFrames =
    /^Choose a shorter clip or lower the frame rate; GIFs are limited to (\d+) frames\.$/.exec(
      message,
    )

  if (gifFrames) return `Pendekkan klip atau kurangi laju frame. Batas GIF: ${gifFrames[1]} frame.`

  const botCheck =
    /^(YouTube|Instagram|Facebook) is asking for a bot check, so this link cannot be resolved right now\. Try again later\.$/.exec(
      message,
    )

  if (botCheck)
    return `${botCheck[1]} meminta pemeriksaan bot, jadi tautan belum bisa diproses. Coba lagi nanti.`

  const blocked =
    /^(YouTube|Instagram|Facebook) blocked this request\. Only public posts work, and access can change without notice\.$/.exec(
      message,
    )

  if (blocked)
    return `${blocked[1]} memblokir permintaan ini. Hanya postingan publik yang didukung, dan akses bisa berubah sewaktu-waktu.`

  const csvRow = /^CSV row (\d+) has more columns than the header\.$/.exec(message)

  if (csvRow) return `Baris CSV ke-${csvRow[1]} memiliki lebih banyak kolom daripada baris judul.`

  const csvHeader = /^The CSV header repeats "([\s\S]*)"\.$/.exec(message)

  if (csvHeader) return `Judul kolom "${csvHeader[1]}" muncul lebih dari sekali dalam CSV.`

  const readFile = /^Could not read (.+)\.$/.exec(message)

  if (readFile) return `File ${readFile[1]} tidak bisa dibaca.`

  const fileTooLarge = /^(.+) is larger than (\d+) MB\.$/.exec(message)

  if (fileTooLarge) return `Ukuran ${fileTooLarge[1]} melebihi ${fileTooLarge[2]} MB.`

  const unreadableImage = /^(.+) is not a readable image\.$/.exec(message)

  if (unreadableImage) return `${unreadableImage[1]} bukan gambar yang bisa dibaca.`

  const requiredField = /^Complete the required field “([\s\S]*)”\.$/.exec(message)

  if (requiredField) return `Isi kolom wajib “${requiredField[1]}”.`

  const fieldLength = /^“([\s\S]*)” allows at most (\d+) characters\.$/.exec(message)

  if (fieldLength) return `Kolom “${fieldLength[1]}” menerima maksimal ${fieldLength[2]} karakter.`

  const fieldValue = /^Invalid value for “([\s\S]*)”\.$/.exec(message)

  if (fieldValue) return `Isian untuk “${fieldValue[1]}” tidak valid.`

  const fieldOption = /^Choose an available option for “([\s\S]*)”\.$/.exec(message)

  if (fieldOption) return `Pilih salah satu opsi yang tersedia untuk “${fieldOption[1]}”.`

  if (message.startsWith("OCR failed:")) return "OCR tidak bisa mengenali teks pada file ini."

  return "Pemrosesan gagal. Periksa file atau pengaturan, lalu coba lagi."
}
