import type { ToolDefinition } from "./registry"

type ToolPath = NonNullable<ToolDefinition["to"]>

const CONTENT: Record<
  ToolPath,
  { title: string; description: string; guide: string; related: readonly ToolPath[] }
> = {
  "/qr-code": {
    title: "QR Code Generator & Scanner — Create or Read QR Codes",
    description:
      "Create a QR code from text or a URL and download it as PNG or SVG, or scan a QR code from an image. Processing stays in your browser.",
    guide:
      "Enter a URL or text to create a downloadable QR code, or choose an image to read its QR code. Copy the decoded content or save your code as a PNG or SVG. This tool does not create a live camera scanner.",
    related: ["/image/convert", "/image/compress"],
  },
  "/barcode": {
    title: "Barcode Generator & Scanner — Code 128, EAN-13, UPC-A",
    description:
      "Create Code 128, EAN-13 or UPC-A barcodes and download them as PNG or SVG, or read a barcode from an image. Processing stays in your browser.",
    guide:
      "Choose Code 128 for text and numbers, EAN-13 for 12 retail digits, or UPC-A for 11 digits. The tool adds the check digit and lets you download a PNG or SVG. To read a barcode, choose a clear image with the full code visible; decoding happens locally.",
    related: ["/qr-code", "/image/convert"],
  },
  "/image/convert": {
    title: "Image Converter — Convert HEIC to JPG, PNG, WebP & More",
    description:
      "Convert HEIC and HEIF photos to JPG, or change images between JPG, PNG, WebP, AVIF, GIF and TIFF. Trace an image to SVG. Files stay in your browser.",
    guide:
      "Choose one or more HEIC, HEIF or other supported images and select JPG or another output format. Download one converted image directly or download a ZIP for multiple images. Use JPG for photos, PNG for transparency, or WebP for web delivery. SVG tracing works best with simple artwork.",
    related: ["/image/compress", "/image/resize"],
  },
  "/image/svg-to-image": {
    title: "SVG to PNG Converter — Convert SVG to PNG or WebP",
    description:
      "Convert SVG files to PNG or WebP at a chosen width. Transparent backgrounds are preserved and external references are blocked. Everything runs in your browser.",
    guide:
      "Choose a self-contained SVG, set the output width, and download a PNG or WebP. The height follows the SVG's aspect ratio. SVGs that reference external images, fonts, or stylesheets are rejected so the result stays predictable and private.",
    related: ["/image/convert", "/image/compress"],
  },
  "/image/compress": {
    title: "Compress Images Online — HEIC, JPG, PNG & WebP",
    description:
      "Compress HEIC, HEIF, JPG, PNG, WebP, AVIF, GIF or TIFF images in your browser. Adjust compression, compare before and after sizes, and download without uploading.",
    guide:
      "Choose a HEIC, HEIF or other image and pick a format and quality. HEIC and HEIF inputs are exported as JPEG when keeping the original format. Compare the result with the original. PNG compression is lossless, so an already optimized PNG may not shrink further.",
    related: ["/image/batch-compress", "/image/resize"],
  },
  "/image/batch-compress": {
    title: "Batch Image Compressor — Compress Multiple Images",
    description:
      "Compress up to 50 images at once. Apply the same settings to JPG, PNG, WebP and other supported images, then download the results as a ZIP.",
    guide:
      "Select up to 50 pictures and choose one set of compression settings for the batch. Review the file sizes and download the successful results together. For different settings per photo, use the single-image compressor.",
    related: ["/image/compress", "/image/convert"],
  },
  "/image/resize": {
    title: "Resize, Rotate and Crop Images Online",
    description:
      "Resize images by pixel dimensions, crop with a preview, or rotate and flip a photo. Edit and download the result in your browser.",
    guide:
      "Open an image and set its width and height. Use the crop controls to frame a portion of the picture, or rotate and flip it before export. Resizing changes pixel dimensions; use image compression when you need a smaller file at the same dimensions.",
    related: ["/image/compress", "/image/convert"],
  },
  "/image/to-text": {
    title: "Image to Text (OCR) — Extract Text from Screenshots",
    description:
      "Extract editable text from a screenshot or photo with local OCR. Copy the text or download a TXT file; your image is never uploaded.",
    guide:
      "Choose a clear screenshot or photo with visible text and extract it. The first use downloads recognition data; the image stays in your browser. Turn on higher accuracy for Japanese text, faint screenshots, and dense text. Complex columns may not keep their original reading order.",
    related: ["/pdf/to-markdown", "/image/convert"],
  },
  "/image/favicon": {
    title: "Favicon Generator — Create favicon.ico & App Icons",
    description:
      "Turn one PNG, JPEG, WebP or AVIF image into favicon.ico, 16–512 px PNG icons, a web manifest, and a ZIP. Runs in your browser without uploading.",
    guide:
      "Choose square artwork, ideally with a transparent background, and generate the package. Download the ZIP and upload favicon.ico, the PNG icons, and site.webmanifest to your site root. Paste the included HTML snippet into the head of your page.",
    related: ["/image/resize", "/image/convert"],
  },
  "/image/watermark": {
    title: "Image Watermark — Add Text or Logo Watermarks Online",
    description:
      "Add a text or logo watermark to PNG, JPEG or WebP images. Set position, opacity, rotation and tiled mode, then download in your browser.",
    guide:
      "Choose a PNG, JPEG or WebP image, then add text or upload a logo. Pick one of nine positions or tile the mark across the image. Adjust opacity, rotation and size before exporting. Transparent PNG logos work best; nothing is uploaded.",
    related: ["/image/resize", "/image/convert"],
  },
  "/image/remove-metadata": {
    title: "Remove Photo Metadata — Strip EXIF & GPS from JPG/PNG",
    description:
      "Remove EXIF, GPS, camera, and text metadata from JPEG and PNG images without re-encoding. See what was removed; pixels stay untouched.",
    guide:
      "Choose a JPEG or PNG photo, run the cleaner, and review the metadata that was removed. Download the cleaned copy and share it safely. The tool removes metadata segments only; it does not resize, recompress, or change the image pixels.",
    related: ["/image/compress", "/image/convert"],
  },
  "/image/to-pdf": {
    title: "Image to PDF Converter — Convert HEIC, JPG & PNG Photos",
    description:
      "Turn HEIC, JPG, PNG and other images into a single PDF, or make a separate PDF per image. Reorder pictures before exporting.",
    guide:
      "Add HEIC, JPG, PNG or other supported photos and scans, then drag them into the order you want. Choose one combined PDF for a multipage document, or export each picture as its own PDF. The conversion does not make text in a scan selectable.",
    related: ["/pdf/merge", "/pdf/to-image"],
  },
  "/image/remove-background": {
    title: "Remove Image Background — Make a Transparent PNG",
    description:
      "Remove a plain or solid-color image background and save a transparent PNG. This browser tool works without an upload or AI model.",
    guide:
      "Choose a photo or graphic with a mostly uniform background and a clearly separated subject. Run background removal and inspect the PNG preview. Busy scenes and backgrounds with colors close to the subject are harder to separate.",
    related: ["/image/resize", "/image/convert"],
  },
  "/pdf/merge": {
    title: "Merge PDF Online — Combine PDFs into One File",
    description:
      "Combine multiple PDF files into one document. Preview and drag pages into order before downloading the merged PDF.",
    guide:
      "Add the PDFs you want to combine, then drag the page thumbnails into the final order. Use this for combining reports or scans into one file. If bookmarks or interactive forms matter, keep the originals; they are not preserved by the merge.",
    related: ["/pdf/reorganize", "/pdf/compress"],
  },
  "/pdf/compress": {
    title: "Compress PDF Online — Reduce PDF File Size",
    description:
      "Optimize a PDF and compare the before and after file sizes. Lossless compression works in your browser without reducing image quality.",
    guide:
      "Choose a PDF and run the optimizer. It looks for ways to shrink the file without lowering image resolution or quality. Some PDFs are already optimized and may not get noticeably smaller.",
    related: ["/pdf/extract", "/pdf/split"],
  },
  "/pdf/extract": {
    title: "Extract PDF Pages — Save Selected Pages as a New PDF",
    description:
      "Select and extract pages from a PDF to create one smaller document. Keep just the pages you want without editing the original.",
    guide:
      "Open the PDF, choose the pages you want to keep and download them as one new PDF. Use Split PDF instead when you need several separate files for different page ranges.",
    related: ["/pdf/split", "/pdf/reorganize"],
  },
  "/pdf/split": {
    title: "Split PDF Online — Separate a PDF by Page Range",
    description:
      "Divide a PDF into smaller documents by selecting page ranges. Download multiple PDFs together in a ZIP file.",
    guide:
      "Open your PDF and set the groups of pages that belong in each output file. Download the results together when you split into multiple parts. If you want several selected pages in just one PDF, use Extract PDF pages.",
    related: ["/pdf/extract", "/pdf/merge"],
  },
  "/pdf/reorganize": {
    title: "Organize PDF Pages — Reorder, Rotate or Delete Pages",
    description:
      "Rearrange PDF pages by dragging thumbnails, rotate sideways pages, or remove unwanted pages before saving a new PDF.",
    guide:
      "Open a PDF to see the page thumbnails. Drag pages into reading order, rotate sideways scans and remove any pages you no longer need. Export a new copy so the original stays unchanged.",
    related: ["/pdf/extract", "/pdf/merge"],
  },
  "/pdf/protect": {
    title: "Protect or Unlock PDF — Add or Remove a PDF Password",
    description:
      "Add AES-256 password protection to a PDF or remove protection using the existing password. The file is processed in your browser.",
    guide:
      "Choose Protect to set a password before sharing the PDF, or Unlock to remove protection from a file you can already open. Unlocking requires the existing password; it does not recover forgotten passwords.",
    related: ["/pdf/compress", "/pdf/annotate"],
  },
  "/pdf/to-image": {
    title: "PDF to Image Converter — PDF to JPG or PNG",
    description:
      "Convert PDF pages to JPG, PNG, WebP, AVIF, GIF or TIFF. Pick pages and resolution, then download one image or a ZIP. No PDF upload required.",
    guide:
      "Open a PDF, select the pages and choose your image format. Use 72 DPI for smaller screen images or 300 DPI for more print detail. One page downloads as an image; multiple pages download in a ZIP. The tool renders full pages, not just the pictures embedded in them.",
    related: ["/image/compress", "/image/to-pdf"],
  },
  "/pdf/to-word": {
    title: "PDF to Word Converter — Extract Text to DOCX",
    description:
      "Convert selectable text in a PDF into an editable Word document. Works in your browser; scanned pages without text are not supported.",
    guide:
      "Open a PDF with selectable text and convert it to DOCX. Use this when you need editable copy rather than an exact reproduction of the page. Scanned PDFs need OCR first, and the original layout may not carry over.",
    related: ["/word/to-pdf", "/pdf/to-excel"],
  },
  "/pdf/to-excel": {
    title: "PDF to Excel Converter — Extract Text to XLSX",
    description:
      "Export selectable PDF text to an Excel workbook. Yohaku infers rows and columns from text positions; scanned documents need OCR first.",
    guide:
      "Select a text-based PDF and export it to XLSX. Check the resulting rows and columns before using them in calculations; columns are inferred from the PDF layout, and the converter does not reconstruct formulas.",
    related: ["/excel/to-pdf", "/pdf/to-word"],
  },
  "/pdf/sign": {
    title: "Sign PDF Online — Draw or Upload a Signature",
    description:
      "Draw a signature or import a signature image, then place it on PDF pages and download the signed document.",
    guide:
      "Open the PDF and draw a signature or choose a signature image. Position it on the page before saving. This adds a visible signature mark, not a certificate-backed digital signature.",
    related: ["/pdf/annotate", "/pdf/protect"],
  },
  "/pdf/annotate": {
    title: "Add Page Numbers or a Watermark to PDF Online",
    description:
      "Number PDF pages or stamp a text or logo watermark. Choose the position and page range and save a new copy.",
    guide:
      "Open an unlocked PDF, select page numbering or watermarking and choose the pages to stamp. Set the number position or adjust the watermark placement and opacity. Rewriting a PDF can invalidate existing digital signatures.",
    related: ["/pdf/reorganize", "/pdf/protect"],
  },
  "/pdf/form-fill": {
    title: "Fill PDF Forms Online — Complete PDF Form Fields",
    description:
      "Fill standard PDF form fields, including text boxes, checkboxes, radio buttons, and dropdowns. The PDF stays in your browser and downloads as an editable PDF.",
    guide:
      "Choose a fillable PDF and enter its form values. Text fields, checkboxes, radio groups, and single-choice dropdowns are supported. Scanned pages without form fields and XFA forms are not supported. Existing digital signatures may be invalidated when the filled PDF is saved.",
    related: ["/pdf/sign", "/pdf/annotate"],
  },
  "/pdf/flatten-forms": {
    title: "Flatten PDF Forms Online",
    description:
      "Flatten a standard PDF AcroForm in your browser. Field values stay visible as page content, but the fields can no longer be edited. Your file is not uploaded.",
    guide:
      "Choose a standard PDF with interactive form fields and flatten it. The output keeps visible field values as page content and removes the controls. You cannot undo this in the output. Flattening is not secure redaction. People can still copy visible values. Saving may invalidate digital signatures. Password-protected, XFA, scanned, or fieldless PDFs are not supported.",
    related: ["/pdf/form-fill", "/pdf/annotate"],
  },
  "/excel/to-pdf": {
    title: "Excel to PDF Converter — Turn XLSX Sheets into PDFs",
    description:
      "Convert XLSX spreadsheets into printable PDF tables. Choose the paper size and orientation without uploading the workbook.",
    guide:
      "Select an XLSX workbook and choose the paper size and orientation. Landscape gives wide tables more room. This is a table export, not an exact replica of the spreadsheet: charts and merged-cell layout are not preserved.",
    related: ["/pdf/to-excel", "/pdf/merge"],
  },
  "/csv-excel": {
    title: "CSV to Excel Converter — Convert CSV to XLSX or Excel to CSV",
    description:
      "Convert CSV files to Excel XLSX workbooks, or export a selected worksheet from an Excel workbook as CSV. Files stay in your browser.",
    guide:
      "Choose CSV to Excel to turn a comma-separated file into a workbook, or Excel to CSV to export one worksheet. The first CSV row becomes the header row. Excel-to-CSV output uses UTF-8 with a BOM so Excel opens it correctly.",
    related: ["/excel/to-pdf", "/pdf/to-excel"],
  },
  "/json-csv": {
    title: "JSON to CSV Converter — Convert JSON to CSV or CSV to JSON",
    description:
      "Convert a JSON array of objects into CSV, or turn a CSV table into a JSON array. Quoted commas, newlines, and escaped quotes are supported locally.",
    guide:
      "Choose JSON to CSV when your file is an array of objects; keys become columns and nested values are stored as JSON text. Choose CSV to JSON to use the first row as the header and emit an array of string-valued objects. The file stays in your browser.",
    related: ["/csv-excel", "/excel/to-pdf"],
  },
  "/word/to-pdf": {
    title: "Word to PDF Converter — Convert DOCX to PDF",
    description:
      "Render a Word DOCX file as a PDF in your browser. Download a copy for reading, printing or sharing without uploading the document.",
    guide:
      "Choose a DOCX file, convert it and open the resulting PDF to check the pages before sharing. Save older DOC files as DOCX first; this tool does not convert the legacy DOC format.",
    related: ["/pdf/to-word", "/pdf/compress"],
  },
  "/markdown/to-word": {
    title: "Markdown to Word Converter — Convert MD to DOCX",
    description:
      "Convert Markdown text or a .md file to an editable Word DOCX document. Headings, emphasis, lists, links, quotes, code blocks and simple tables are supported; files stay in your browser.",
    guide:
      "Paste or type Markdown, or open an .md file. Convert it to DOCX and review the downloaded document. The converter supports common Markdown blocks; advanced extensions and exact page layout are not preserved.",
    related: ["/word/to-markdown", "/markdown/to-pdf"],
  },
  "/markdown/to-pdf": {
    title: "Markdown to PDF Converter — Convert MD to PDF",
    description:
      "Turn Markdown text or a .md file into a paginated, searchable PDF. Common headings, lists, emphasis, links, quotes, code blocks and simple tables are supported locally.",
    guide:
      "Paste or type Markdown, or open an .md file, then convert and download the PDF. The PDF is laid out for reading and printing; complex Markdown extensions and original web styling are not included.",
    related: ["/markdown/to-word", "/pdf/to-markdown"],
  },
  "/word/to-markdown": {
    title: "Word to Markdown Converter — Convert DOCX to MD",
    description:
      "Convert a Word DOCX document to Markdown. Extract text, heading levels, lists and simple tables in your browser without uploading the file.",
    guide:
      "Choose a DOCX file to extract its readable document text as Markdown. Text emphasis, heading levels, lists and tables are recognized. Images, page layout, and older .doc files are not supported.",
    related: ["/markdown/to-word", "/word/to-pdf"],
  },
  "/pdf/to-markdown": {
    title: "PDF to Markdown Converter — OCR Scanned PDFs to MD",
    description:
      "Convert selectable PDF text and scanned pages to Markdown with page breaks. OCR runs in your browser; your PDF is never uploaded.",
    guide:
      "Choose a PDF to convert its pages to Markdown. Selectable text is extracted directly; scanned pages can be recognized locally with OCR. First use downloads the OCR engine and its data, while your PDF stays on your device. Page breaks and approximate reading order are included, but complex layouts may be reordered.",
    related: ["/pdf/to-word", "/markdown/to-pdf"],
  },
  "/powerpoint/to-pdf": {
    title: "PowerPoint to PDF Converter — Convert PPTX Slides",
    description:
      "Turn PPTX slides into a PDF with one page per slide. Export supported text, shapes, images and tables in your browser.",
    guide:
      "Select a PPTX presentation and download the slide deck as a PDF. The output is static, so animations are not included. Save legacy PPT files as PPTX first, and review slides with complex graphics before sharing.",
    related: ["/pdf/to-image", "/pdf/compress"],
  },
  "/media/video-to-mp3": {
    title: "Video to MP3 Converter — Extract Audio from Video",
    description:
      "Turn the audio track of a local video into an MP3. Select a video file and download the audio without uploading the original.",
    guide:
      "Choose an MP4, MOV, WebM or another supported video with an audio track and convert it. The result is a 192 kbps MP3 with no video. Use the social downloader instead if you are starting with a supported public URL rather than a file.",
    related: ["/media/social-downloader"],
  },
  "/media/video-to-gif": {
    title: "Video to GIF Converter — Make an Animated GIF from a Clip",
    description:
      "Convert a short video clip into an animated GIF. Choose the clip range, frame rate and output width; processing stays on your device.",
    guide:
      "Choose a local video, set the start and end time, and pick a frame rate and output width. Keep clips short for smaller GIFs. Source video files are not uploaded.",
    related: ["/media/video-to-mp3", "/image/compress"],
  },
  "/media/social-downloader": {
    title: "YouTube, Instagram & Facebook Video Downloader",
    description:
      "Download videos or extract audio from supported public YouTube, Instagram and Facebook links. Private or login-protected posts are not supported.",
    guide:
      "Paste a supported public video URL and choose an available download or audio option. Use this only for media you are allowed to download. For a video already saved on your device, use the local Video to MP3 converter.",
    related: ["/media/video-to-mp3"],
  },
}

export function toolSearchContent(path: ToolPath) {
  return CONTENT[path]
}
