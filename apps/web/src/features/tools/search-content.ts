import type { ToolDefinition } from "./registry"

type ToolPath = NonNullable<ToolDefinition["to"]>

const CONTENT: Record<
  ToolPath,
  {
    title: string
    description: string
    guide: string
    guideId: string
    related: readonly ToolPath[]
  }
> = {
  "/qr-code": {
    title: "QR Code Generator & Scanner — Create or Read QR Codes",
    description:
      "Create a QR code from text or a URL and download it as PNG or SVG, or scan a QR code from an image. Processing stays in your browser.",
    guide:
      "Enter a URL or text to create a downloadable QR code, or choose an image to read its QR code. Copy the decoded content or save your code as a PNG or SVG. This tool does not create a live camera scanner.",
    guideId:
      "Masukkan URL atau teks untuk membuat kode QR, atau pilih gambar untuk membaca kodenya. Salin isi kode yang terbaca atau simpan kode yang dibuat sebagai PNG atau SVG. Alat ini tidak memakai kamera.",
    related: ["/image/convert", "/image/compress"],
  },
  "/barcode": {
    title: "Barcode Generator & Scanner — Code 128, EAN-13, UPC-A",
    description:
      "Create Code 128, EAN-13 or UPC-A barcodes and download them as PNG or SVG, or read a barcode from an image. Processing stays in your browser.",
    guide:
      "Choose Code 128 for text and numbers, EAN-13 for 12 retail digits, or UPC-A for 11 digits. The tool adds the check digit and lets you download a PNG or SVG. To read a barcode, choose a clear image with the full code visible; decoding happens locally.",
    guideId:
      "Pilih Code 128 untuk teks dan angka, EAN-13 untuk 12 digit, atau UPC-A untuk 11 digit. Alat ini menambahkan digit pemeriksa. Unduh hasilnya sebagai PNG atau SVG. Untuk membaca barcode, pilih gambar yang menampilkan seluruh kode dengan jelas.",
    related: ["/qr-code", "/image/convert"],
  },
  "/image/convert": {
    title: "Image Converter — Convert HEIC to JPG, PNG, WebP & More",
    description:
      "Convert HEIC and HEIF photos to JPG, or change images between JPG, PNG, WebP, AVIF, GIF and TIFF. Trace an image to SVG. Files stay in your browser.",
    guide:
      "Choose one or more HEIC, HEIF or other supported images and select JPG or another output format. Download one converted image directly or download a ZIP for multiple images. Use JPG for photos, PNG for transparency, or WebP for web delivery. SVG tracing works best with simple artwork.",
    guideId:
      "Pilih gambar HEIC, HEIF, atau format lain yang didukung. Pilih JPG atau format hasil lain. Unduh satu gambar langsung atau beberapa gambar sebagai ZIP. Pilih JPG untuk foto, PNG untuk transparansi, dan WebP untuk web. Konversi ke SVG paling cocok untuk ilustrasi sederhana.",
    related: ["/image/compress", "/image/resize"],
  },
  "/image/svg-to-image": {
    title: "SVG to PNG Converter — Convert SVG to PNG or WebP",
    description:
      "Convert SVG files to PNG or WebP at a chosen width. Transparent backgrounds are preserved and external references are blocked. Everything runs in your browser.",
    guide:
      "Choose one or more self-contained SVGs and set a shared output width. Download a PNG or WebP for one file, or a ZIP for several. Each image keeps its aspect ratio. SVGs that reference external images, fonts, or stylesheets are rejected.",
    guideId:
      "Pilih satu atau beberapa SVG, lalu tentukan lebar hasilnya. Unduh satu gambar sebagai PNG atau WebP, atau beberapa gambar sebagai ZIP. Rasio tiap gambar tetap sama. SVG yang merujuk ke gambar, font, atau stylesheet eksternal akan ditolak.",
    related: ["/image/convert", "/image/compress"],
  },
  "/image/compress": {
    title: "Compress Images Online — HEIC, JPG, PNG & WebP",
    description:
      "Compress HEIC, HEIF, JPG, PNG, WebP, AVIF, GIF or TIFF images in your browser. Adjust compression, compare before and after sizes, and download without uploading.",
    guide:
      "Choose one or more images and pick a format and quality. Multiple images download together as a ZIP. HEIC and HEIF inputs are exported as JPEG when keeping the original format. PNG compression is lossless, so an already optimized PNG may not shrink further.",
    guideId:
      "Pilih gambar, format, dan kualitas. Unduh beberapa hasil sekaligus sebagai ZIP. Jika memilih format asli, HEIC dan HEIF diekspor sebagai JPEG. Kompresi PNG tidak mengurangi kualitas, jadi PNG yang sudah dioptimalkan mungkin tidak bisa diperkecil lagi.",
    related: ["/image/convert", "/image/resize"],
  },
  "/image/batch-compress": {
    title: "Batch Image Compressor — Compress Multiple Images",
    description:
      "Compress up to 100 images at once. Apply the same settings to JPG, PNG, WebP and other supported images, then download the results as a ZIP.",
    guide:
      "Select up to 100 pictures and choose one set of compression settings for the batch. Review the file sizes and download the successful results together. To use different settings, compress photos separately.",
    guideId:
      "Pilih hingga 100 gambar dan gunakan setelan kompresi yang sama. Bandingkan ukuran file, lalu unduh semua hasil yang berhasil. Kompres gambar secara terpisah jika setelannya berbeda.",
    related: ["/image/resize", "/image/convert"],
  },
  "/image/resize": {
    title: "Resize, Rotate and Crop Images Online",
    description:
      "Resize images by pixel dimensions, crop with a preview, or rotate and flip a photo. Edit and download the result in your browser.",
    guide:
      "Open an image and set its width and height. Use the crop controls to frame a portion of the picture, or rotate and flip it before export. Resizing changes pixel dimensions; use image compression when you need a smaller file at the same dimensions.",
    guideId:
      "Buka gambar dan atur lebar serta tingginya. Potong, putar, atau balik gambar sebelum mengunduhnya. Gunakan kompresi jika ingin mengurangi ukuran file tanpa mengubah dimensi piksel.",
    related: ["/image/compress", "/image/convert"],
  },
  "/image/to-text": {
    title: "Image to Text (OCR) — Extract Text from Screenshots",
    description:
      "Extract editable text from a screenshot or photo with local OCR. Copy the text or download a TXT file; your image is never uploaded.",
    guide:
      "Choose a clear screenshot or photo with visible text and extract it. The first use downloads recognition data; the image stays in your browser. Turn on higher accuracy for Japanese text, faint screenshots, and dense text. Complex columns may not keep their original reading order.",
    guideId:
      "Pilih tangkapan layar atau foto dengan teks yang jelas. Data pengenal teks diunduh saat pertama kali dipakai, tetapi gambar tetap di browser. Pilih akurasi tinggi untuk teks Jepang, teks yang samar, atau teks yang rapat. Urutan baca pada halaman berkolom bisa berubah.",
    related: ["/pdf/to-markdown", "/image/convert"],
  },
  "/image/favicon": {
    title: "Favicon Generator — Create favicon.ico & App Icons",
    description:
      "Turn one PNG, JPEG, WebP or AVIF image into favicon.ico, 16–512 px PNG icons, a web manifest, and a ZIP. Runs in your browser without uploading.",
    guide:
      "Choose square artwork, ideally with a transparent background, and generate the package. Download the ZIP and upload favicon.ico, the PNG icons, and site.webmanifest to your site root. Paste the included HTML snippet into the head of your page.",
    guideId:
      "Pilih gambar persegi, sebaiknya dengan latar transparan, lalu unduh paket ZIP. Letakkan favicon.ico, ikon PNG, dan site.webmanifest di direktori utama situs. Tempel potongan HTML yang disertakan ke bagian head halaman.",
    related: ["/image/resize", "/image/convert"],
  },
  "/image/watermark": {
    title: "Image Watermark — Add Text or Logo Watermarks Online",
    description:
      "Add a text or logo watermark to PNG, JPEG or WebP images. Set position, opacity, rotation and tiled mode, then download in your browser.",
    guide:
      "Choose one or more PNG, JPEG, or WebP images, then add text or choose a logo. Use a fixed position or repeat the mark across each image. Download one image directly or several as a ZIP. Files stay in your browser.",
    guideId:
      "Pilih satu atau beberapa gambar PNG, JPEG, atau WebP, lalu tambahkan teks atau logo. Pilih posisi tetap atau ulangi tanda air di seluruh gambar. Unduh satu gambar langsung atau beberapa gambar sebagai ZIP. File tetap di browser.",
    related: ["/image/resize", "/image/convert"],
  },
  "/image/remove-metadata": {
    title: "Remove Photo Metadata — Strip EXIF & GPS from JPG/PNG",
    description:
      "Remove EXIF, GPS, camera, and text metadata from JPEG and PNG images without re-encoding. See what was removed; pixels stay untouched.",
    guide:
      "Choose a JPEG or PNG photo, run the cleaner, and review the metadata that was removed. Download the cleaned copy and share it safely. The tool removes metadata segments only; it does not resize, recompress, or change the image pixels.",
    guideId:
      "Pilih foto JPEG atau PNG, lalu periksa metadata yang dihapus sebelum mengunduh salinannya. Alat ini hanya menghapus bagian metadata. Dimensi, kompresi, dan piksel gambar tidak berubah.",
    related: ["/image/compress", "/image/convert"],
  },
  "/image/to-pdf": {
    title: "Image to PDF Converter — Convert HEIC, JPG & PNG Photos",
    description:
      "Turn HEIC, JPG, PNG and other images into a single PDF, or make a separate PDF per image. Reorder pictures before exporting.",
    guide:
      "Add HEIC, JPG, PNG or other supported photos and scans, then drag them into the order you want. Choose one combined PDF for a multipage document, or export each picture as its own PDF. The conversion does not make text in a scan selectable.",
    guideId:
      "Pilih foto atau pindaian HEIC, JPG, PNG, atau format lain yang didukung. Seret gambar untuk mengatur urutannya. Gabungkan semua gambar dalam satu PDF atau buat PDF terpisah untuk tiap gambar. Teks dalam pindaian tetap tidak bisa diseleksi.",
    related: ["/pdf/merge", "/pdf/to-image"],
  },
  "/image/remove-background": {
    title: "Remove Image Background — Make a Transparent PNG",
    description:
      "Remove a plain or solid-color image background and save a transparent PNG. This browser tool works without an upload or AI model.",
    guide:
      "Choose a photo or graphic with a mostly uniform background and a clearly separated subject. Run background removal and inspect the PNG preview. Busy scenes and backgrounds with colors close to the subject are harder to separate.",
    guideId:
      "Pilih gambar dengan latar yang warnanya seragam dan subjek yang terlihat jelas. Hapus latarnya, lalu periksa pratinjau PNG. Latar yang ramai atau warnanya mirip dengan subjek lebih sulit dipisahkan.",
    related: ["/image/resize", "/image/convert"],
  },
  "/pdf/merge": {
    title: "Merge PDF Online — Combine PDFs into One File",
    description:
      "Combine multiple PDF files into one document. Preview and drag pages into order before downloading the merged PDF.",
    guide:
      "Add the PDFs you want to combine, then drag the page thumbnails into the final order. Use this for combining reports or scans into one file. If bookmarks or interactive forms matter, keep the originals; they are not preserved by the merge.",
    guideId:
      "Tambahkan PDF yang ingin digabungkan, lalu seret pratinjau halaman untuk mengatur urutannya. Simpan file asli jika masih perlu penanda halaman atau formulir interaktif. Keduanya tidak ikut digabungkan.",
    related: ["/pdf/reorganize", "/pdf/compress"],
  },
  "/pdf/compress": {
    title: "Compress PDF Online — Reduce PDF File Size",
    description:
      "Compress a PDF in your browser and compare the before and after sizes. Recompress embedded images at the quality you choose while text stays sharp.",
    guide:
      "Choose a PDF, set the image quality slider, and run compression. Quality 100 keeps images as they are and only runs lossless optimization. Lower values recompress images more, so image-heavy PDFs shrink further. Text and vector graphics stay sharp, and files are processed in your browser.",
    guideId:
      "Pilih PDF, atur kualitas gambar, lalu mulai kompresi. Kualitas 100 mempertahankan gambar asli dan hanya menjalankan optimasi lossless. Nilai lebih rendah mengompres gambar lebih kuat, sehingga PDF berisi gambar menyusut lebih banyak. Teks dan grafik vektor tetap tajam, dan file diproses di browser Anda.",
    related: ["/pdf/extract", "/pdf/split"],
  },
  "/pdf/extract": {
    title: "Extract PDF Pages — Save Selected Pages as a New PDF",
    description:
      "Select and extract pages from a PDF to create one smaller document. Keep just the pages you want without editing the original.",
    guide:
      "Open the PDF, choose the pages you want to keep and download them as one new PDF. Use Split PDF instead when you need several separate files for different page ranges.",
    guideId:
      "Buka PDF, pilih halaman yang ingin disimpan, lalu unduh sebagai satu PDF baru. Gunakan alat Pisahkan PDF jika setiap rentang halaman perlu disimpan sebagai file terpisah.",
    related: ["/pdf/split", "/pdf/reorganize"],
  },
  "/pdf/split": {
    title: "Split PDF Online — Separate a PDF by Page Range",
    description:
      "Divide a PDF into smaller documents by selecting page ranges. Download multiple PDFs together in a ZIP file.",
    guide:
      "Open your PDF and set the groups of pages that belong in each output file. Download the results together when you split into multiple parts. If you want several selected pages in just one PDF, use Extract PDF pages.",
    guideId:
      "Buka PDF, lalu tentukan halaman yang masuk ke tiap file hasil. Unduh semua bagian sekaligus. Jika beberapa halaman pilihan perlu disimpan dalam satu file saja, gunakan alat Ambil halaman PDF.",
    related: ["/pdf/extract", "/pdf/merge"],
  },
  "/pdf/reorganize": {
    title: "Organize PDF Pages — Reorder, Rotate or Delete Pages",
    description:
      "Rearrange PDF pages by dragging thumbnails, rotate sideways pages, or remove unwanted pages before saving a new PDF.",
    guide:
      "Open a PDF to see the page thumbnails. Drag pages into reading order, rotate sideways scans and remove any pages you no longer need. Export a new copy so the original stays unchanged.",
    guideId:
      "Buka PDF untuk melihat pratinjau halaman. Seret untuk mengubah urutan, putar halaman yang miring, atau hapus halaman yang tidak perlu. Unduh salinan baru tanpa mengubah file asli.",
    related: ["/pdf/extract", "/pdf/merge"],
  },
  "/pdf/protect": {
    title: "Protect or Unlock PDF — Add or Remove a PDF Password",
    description:
      "Add AES-256 password protection to a PDF or remove protection using the existing password. The file is processed in your browser.",
    guide:
      "Choose Protect to set a password before sharing the PDF, or Unlock to remove protection from a file you can already open. Unlocking requires the existing password; it does not recover forgotten passwords.",
    guideId:
      "Pilih Lindungi untuk memasang kata sandi, atau pilih Buka kunci untuk menghapus perlindungan. Anda perlu kata sandi PDF yang sekarang. Alat ini tidak dapat memulihkan kata sandi yang terlupa.",
    related: ["/pdf/compress", "/pdf/annotate"],
  },
  "/pdf/to-image": {
    title: "PDF to Image Converter — PDF to JPG or PNG",
    description:
      "Convert PDF pages to JPG, PNG, WebP, AVIF, GIF or TIFF. Pick pages and resolution, then download one image or a ZIP. No PDF upload required.",
    guide:
      "Open a PDF, select the pages and choose your image format. Use 72 DPI for smaller screen images or 300 DPI for more print detail. One page downloads as an image; multiple pages download in a ZIP. The tool renders full pages, not just the pictures embedded in them.",
    guideId:
      "Buka PDF, lalu pilih halaman dan format gambar. Gunakan 72 DPI agar file lebih kecil atau 300 DPI agar hasil cetak lebih tajam. Satu halaman diunduh sebagai gambar, beberapa halaman sebagai ZIP. Seluruh halaman dirender, termasuk teks dan gambar.",
    related: ["/image/compress", "/image/to-pdf"],
  },
  "/pdf/to-word": {
    title: "PDF to Word Converter — Extract Text and OCR to DOCX",
    description:
      "Convert selectable PDF text or scanned pages into an editable Word document with local OCR. Your PDF stays in your browser.",
    guide:
      "Open a PDF and convert its text to DOCX. Selectable pages are read directly; enable OCR to recognize scanned pages locally. Use this for editable copy rather than an exact reproduction of the page, since complex layouts may shift.",
    guideId:
      "Buka PDF lalu konversi teksnya ke DOCX. Halaman dengan teks dibaca langsung; aktifkan OCR untuk mengenali halaman hasil pindai di perangkat Anda. Hasilnya bisa diedit, tetapi tata letak asli yang rumit bisa berubah.",
    related: ["/word/to-pdf", "/pdf/to-excel"],
  },
  "/pdf/to-excel": {
    title: "PDF to Excel Converter — Extract Text and OCR to XLSX",
    description:
      "Export selectable PDF text or scanned pages to an Excel workbook with local OCR. Yohaku infers rows and columns from text positions.",
    guide:
      "Select a PDF and export it to XLSX. Enable OCR to recognize scanned pages locally. Check the resulting rows and columns before using them in calculations; columns are inferred from the PDF layout, and the converter does not reconstruct formulas.",
    guideId:
      "Pilih PDF lalu ekspor ke XLSX. Aktifkan OCR untuk mengenali halaman hasil pindai di perangkat Anda. Periksa baris dan kolom sebelum memakai hasilnya untuk perhitungan. Posisi kolom diperkirakan dari tata letak PDF dan rumus tidak dibuat ulang.",
    related: ["/excel/to-pdf", "/pdf/to-word"],
  },
  "/pdf/sign": {
    title: "Sign PDF Online — Draw or Upload a Signature",
    description:
      "Draw a signature or import a signature image, then place it on PDF pages and download the signed document.",
    guide:
      "Open the PDF and draw a signature or choose a signature image. Position it on the page before saving. This adds a visible signature mark, not a certificate-backed digital signature.",
    guideId:
      "Buka PDF, lalu gambar tanda tangan atau pilih gambar tanda tangan. Atur posisinya pada halaman sebelum menyimpan. Ini menambahkan tanda tangan yang terlihat, bukan tanda tangan digital bersertifikat.",
    related: ["/pdf/annotate", "/pdf/protect"],
  },
  "/pdf/annotate": {
    title: "Add Page Numbers or a Watermark to PDF Online",
    description:
      "Number PDF pages or stamp a text or logo watermark. Choose the position and page range and save a new copy.",
    guide:
      "Open an unlocked PDF, select page numbering or watermarking and choose the pages to stamp. Set the number position or adjust the watermark placement and opacity. Rewriting a PDF can invalidate existing digital signatures.",
    guideId:
      "Buka PDF yang tidak terkunci dan pilih nomor halaman atau tanda air. Tentukan halaman yang ingin diberi tanda. Atur posisi nomor, atau posisi dan opasitas tanda air. Menyimpan salinan baru bisa membatalkan tanda tangan digital yang sudah ada.",
    related: ["/pdf/reorganize", "/pdf/protect"],
  },
  "/pdf/form-fill": {
    title: "Fill PDF Forms Online — Complete PDF Form Fields",
    description:
      "Fill standard PDF form fields, including text boxes, checkboxes, radio buttons, and dropdowns. The PDF stays in your browser and downloads as an editable PDF.",
    guide:
      "Choose a fillable PDF and enter its form values. Text fields, checkboxes, radio groups, and single-choice dropdowns are supported. Scanned pages without form fields and XFA forms are not supported. Existing digital signatures may be invalidated when the filled PDF is saved.",
    guideId:
      "Pilih PDF yang memiliki formulir, lalu isi nilainya. Alat ini mendukung kolom teks, kotak centang, tombol radio, dan daftar pilihan tunggal. Pindaian tanpa kolom formulir dan formulir XFA tidak didukung. Menyimpan hasil bisa membatalkan tanda tangan digital yang sudah ada.",
    related: ["/pdf/sign", "/pdf/annotate"],
  },
  "/pdf/flatten-forms": {
    title: "Flatten PDF Forms Online",
    description:
      "Flatten a standard PDF AcroForm in your browser. Field values stay visible as page content, but the fields can no longer be edited. Your file is not uploaded.",
    guide:
      "Choose a standard PDF with interactive form fields and flatten it. The output keeps visible field values as page content and removes the controls. You cannot undo this in the output. Flattening is not secure redaction. People can still copy visible values. Saving may invalidate digital signatures. Password-protected, XFA, scanned, or fieldless PDFs are not supported.",
    guideId:
      "Pilih PDF dengan formulir interaktif. Nilai yang terlihat akan menjadi isi halaman dan kolomnya tidak bisa diedit lagi di file hasil. Ini bukan penyensoran data: nilai yang terlihat masih bisa disalin. Menyimpan hasil bisa membatalkan tanda tangan digital. PDF terkunci, formulir XFA, pindaian, dan PDF tanpa formulir tidak didukung.",
    related: ["/pdf/form-fill", "/pdf/annotate"],
  },
  "/excel/to-pdf": {
    title: "Excel to PDF Converter — Turn XLSX Sheets into PDFs",
    description:
      "Convert XLSX spreadsheets into printable PDF tables. Choose the paper size and orientation without uploading the workbook.",
    guide:
      "Select an XLSX workbook and choose the paper size and orientation. Landscape gives wide tables more room. This is a table export, not an exact replica of the spreadsheet: charts and merged-cell layout are not preserved.",
    guideId:
      "Pilih file XLSX, lalu atur ukuran dan orientasi kertas. Orientasi mendatar memberi lebih banyak ruang untuk tabel lebar. Hasilnya berupa tabel. Bagan dan tata letak sel gabungan tidak dipertahankan.",
    related: ["/pdf/to-excel", "/pdf/merge"],
  },
  "/csv-excel": {
    title: "CSV to Excel Converter — Convert CSV to XLSX or Excel to CSV",
    description:
      "Convert CSV files to Excel XLSX workbooks, or export a selected worksheet from an Excel workbook as CSV. Files stay in your browser.",
    guide:
      "Choose CSV to Excel to turn a comma-separated file into a workbook, or Excel to CSV to export one worksheet. The first CSV row becomes the header row. Excel-to-CSV output uses UTF-8 with a BOM so Excel opens it correctly.",
    guideId:
      "Pilih CSV ke Excel untuk membuat buku kerja, atau Excel ke CSV untuk mengekspor satu lembar. Baris pertama CSV menjadi judul kolom. Hasil CSV memakai UTF-8 dengan BOM agar Excel mengenali karakternya.",
    related: ["/excel/to-pdf", "/pdf/to-excel"],
  },
  "/json-csv": {
    title: "JSON to CSV Converter — Convert JSON to CSV or CSV to JSON",
    description:
      "Convert a JSON array of objects into CSV, or turn a CSV table into a JSON array. Quoted commas, newlines, and escaped quotes are supported locally.",
    guide:
      "Choose JSON to CSV when your file is an array of objects; keys become columns and nested values are stored as JSON text. Choose CSV to JSON to use the first row as the header and emit an array of string-valued objects. The file stays in your browser.",
    guideId:
      "Pilih JSON ke CSV untuk mengubah larik objek menjadi tabel. Kunci menjadi kolom dan nilai bersarang disimpan sebagai teks JSON. Pada CSV ke JSON, baris pertama menjadi kunci dan semua nilai ditulis sebagai string. File tetap di browser.",
    related: ["/csv-excel", "/excel/to-pdf"],
  },
  "/word/to-pdf": {
    title: "Word to PDF Converter — Convert DOCX to PDF",
    description:
      "Render a Word DOCX file as a PDF in your browser. Download a copy for reading, printing or sharing without uploading the document.",
    guide:
      "Choose a DOCX file, convert it and open the resulting PDF to check the pages before sharing. Save older DOC files as DOCX first; this tool does not convert the legacy DOC format.",
    guideId:
      "Pilih DOCX, konversi, lalu periksa halaman pada PDF hasil sebelum membagikannya. Simpan file DOC lama sebagai DOCX terlebih dahulu karena format DOC tidak didukung.",
    related: ["/pdf/to-word", "/pdf/compress"],
  },
  "/markdown/to-word": {
    title: "Markdown to Word Converter — Convert MD to DOCX",
    description:
      "Convert Markdown text or a .md file to an editable Word DOCX document. Headings, emphasis, lists, links, quotes, code blocks and simple tables are supported; files stay in your browser.",
    guide:
      "Paste or type Markdown, or open an .md file. Convert it to DOCX and review the downloaded document. The converter supports common Markdown blocks; advanced extensions and exact page layout are not preserved.",
    guideId:
      "Ketik atau tempel Markdown, atau buka file .md. Konversi ke DOCX dan periksa hasilnya. Blok Markdown umum didukung. Ekstensi lanjutan dan tata letak persis tidak dipertahankan.",
    related: ["/word/to-markdown", "/markdown/to-pdf"],
  },
  "/markdown/to-pdf": {
    title: "Markdown to PDF Converter — Convert MD to PDF",
    description:
      "Turn Markdown text or a .md file into a paginated, searchable PDF. Common headings, lists, emphasis, links, quotes, code blocks and simple tables are supported locally.",
    guide:
      "Paste or type Markdown, or open an .md file, then convert and download the PDF. The PDF is laid out for reading and printing; complex Markdown extensions and original web styling are not included.",
    guideId:
      "Ketik atau tempel Markdown, atau buka file .md. Konversi dan unduh PDF untuk dibaca atau dicetak. Ekstensi Markdown yang kompleks dan gaya web asli tidak ikut disalin.",
    related: ["/markdown/to-word", "/pdf/to-markdown"],
  },
  "/word/to-markdown": {
    title: "Word to Markdown Converter — Convert DOCX to MD",
    description:
      "Convert a Word DOCX document to Markdown. Extract text, heading levels, lists and simple tables in your browser without uploading the file.",
    guide:
      "Choose a DOCX file to extract its readable document text as Markdown. Text emphasis, heading levels, lists and tables are recognized. Images, page layout, and older .doc files are not supported.",
    guideId:
      "Pilih DOCX untuk mengambil teksnya sebagai Markdown. Penekanan teks, tingkat judul, daftar, dan tabel bisa dikenali. Gambar, tata letak halaman, dan file .doc lama tidak didukung.",
    related: ["/markdown/to-word", "/word/to-pdf"],
  },
  "/pdf/to-markdown": {
    title: "PDF to Markdown Converter — OCR Scanned PDFs to MD",
    description:
      "Convert selectable PDF text and scanned pages to Markdown with page breaks. OCR runs in your browser; your PDF is never uploaded.",
    guide:
      "Choose a PDF to convert its pages to Markdown. Selectable text is extracted directly; scanned pages can be recognized locally with OCR. First use downloads the OCR engine and its data, while your PDF stays on your device. Page breaks and approximate reading order are included, but complex layouts may be reordered.",
    guideId:
      "Pilih PDF untuk diubah ke Markdown. Teks yang bisa diseleksi diambil langsung. Aktifkan OCR untuk mengenali teks pada pindaian. Data OCR diunduh saat pertama kali dipakai, tetapi PDF tetap di perangkat. Hasil menandai batas halaman, tetapi urutan baca pada tata letak rumit bisa berubah.",
    related: ["/pdf/to-word", "/markdown/to-pdf"],
  },
  "/powerpoint/to-pdf": {
    title: "PowerPoint to PDF Converter — Convert PPTX Slides",
    description:
      "Turn PPTX slides into a PDF with one page per slide. Export supported text, shapes, images and tables in your browser.",
    guide:
      "Select a PPTX presentation and download the slide deck as a PDF. The output is static, so animations are not included. Save legacy PPT files as PPTX first, and review slides with complex graphics before sharing.",
    guideId:
      "Pilih presentasi PPTX dan unduh slide sebagai PDF. Animasi tidak ikut disalin. Simpan file PPT lama sebagai PPTX terlebih dahulu dan periksa hasil slide dengan grafik rumit sebelum membagikannya.",
    related: ["/pdf/to-image", "/pdf/compress"],
  },
  "/media/video-to-mp3": {
    title: "Video to MP3 Converter — Extract Audio from Video",
    description:
      "Turn the audio track of a local video into an MP3. Select a video file and download the audio without uploading the original.",
    guide:
      "Choose an MP4, MOV, WebM or another supported video with an audio track and convert it. The result is a 192 kbps MP3 with no video. Use the social downloader instead if you are starting with a supported public URL rather than a file.",
    guideId:
      "Pilih MP4, MOV, WebM, atau video lain yang didukung dan memiliki trek audio. Hasilnya MP3 192 kbps tanpa video. Jika sumbernya berupa URL publik yang didukung, gunakan pengunduh video publik.",
    related: ["/media/social-downloader"],
  },
  "/media/video-to-gif": {
    title: "Video to GIF Converter — Make an Animated GIF from a Clip",
    description:
      "Convert a short video clip into an animated GIF. Choose the clip range, frame rate and output width; processing stays on your device.",
    guide:
      "Choose a local video, set the start and end time, and pick a frame rate and output width. Keep clips short for smaller GIFs. Source video files are not uploaded.",
    guideId:
      "Pilih video dari perangkat, lalu atur waktu mulai dan akhir, jumlah bingkai per detik, serta lebar GIF. Gunakan klip pendek agar ukuran GIF lebih kecil. Video asli tidak diunggah.",
    related: ["/media/video-to-mp3", "/image/compress"],
  },
  "/media/social-downloader": {
    title: "Instagram & Facebook Video Downloader",
    description:
      "Download videos or extract audio from supported public Instagram and Facebook links. Private or login-protected posts are not supported.",
    guide:
      "Paste a supported public video URL and choose an available download or audio option. Use this only for media you are allowed to download. For a video already saved on your device, use the local Video to MP3 converter.",
    guideId:
      "Tempel URL video publik yang didukung, lalu pilih unduhan video atau audio yang tersedia. Unduh hanya media yang boleh Anda unduh. Untuk video yang sudah tersimpan di perangkat, gunakan alat Video ke MP3.",
    related: ["/media/video-to-mp3"],
  },
}

export function toolSearchContent(path: ToolPath) {
  return CONTENT[path]
}
