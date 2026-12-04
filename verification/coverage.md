# Feature verification inventory

Quint checks the models, not the implementation. “Partial” means only the
specific abstract property named below is checked, not the entire feature.
“Not modeled” means no feature-specific Quint model exists. Existing application
tests are separate and are not represented as formal proofs here.

| Registry feature             | Quint coverage                                              |
| ---------------------------- | ----------------------------------------------------------- |
| QR generator and reader      | Partial: QR input/format gates (`qr-code.qnt`)              |
| Barcode generator and reader | Partial: EAN/UPC checksum arithmetic (`barcode.qnt`)        |
| Image convert                | Partial: batch scheduling and output names                  |
| SVG to image                 | Partial: abstract validation gates (`svg-raster.qnt`)       |
| Image compress               | Partial: batch scheduling and output names                  |
| Batch image compress         | Partial: batch scheduling and output names                  |
| Image resize                 | Partial: finite crop bounds (`image-crop.qnt`)              |
| Image to text                | Partial: OCR bitmap lifecycle (`image-ocr.qnt`)             |
| Favicon generator            | Partial: ICO entry layout (`favicon-ico.qnt`)               |
| Image watermark              | Partial: fixed anchor geometry (`image-watermark.qnt`)      |
| Image metadata cleaner       | Partial: abstract part filtering (`image-metadata.qnt`)     |
| Image to PDF                 | Partial: ideal layout geometry (`image-pdf-layout.qnt`)     |
| Image background removal     | Partial: pre-feather flood fill (`background-mask.qnt`)     |
| PDF merge                    | Partial: page grouping (`pdf-page-runs.qnt`)                |
| PDF compress                 | Partial: validation and call order (`pdf-compress.qnt`)     |
| PDF extract                  | Partial: bounded page selection (`pdf-selection.qnt`)       |
| PDF split                    | Partial: selected ranges and names (`pdf-split.qnt`)        |
| PDF reorganize               | Partial: bounded page edits (`pdf-reorganize.qnt`)          |
| PDF protect                  | Partial: validation and arguments (`pdf-protect.qnt`)       |
| PDF to image                 | Partial: bounded page selection (`pdf-selection.qnt`)       |
| PDF to Word                  | Partial: paragraph and page-break mapping (`pdf-word.qnt`)  |
| PDF to Excel                 | Partial: column widths (`pdf-excel.qnt`)                    |
| PDF sign                     | Partial: idealized placement bounds (`pdf-sign.qnt`)        |
| PDF annotate                 | Partial: bounded page selection (`pdf-selection.qnt`)       |
| Excel to PDF                 | Partial: sheet pagination (`xlsx-pdf-layout.qnt`)           |
| CSV and Excel                | Partial: validation and sheet choice (`csv-excel.qnt`)      |
| JSON and CSV                 | Partial: bounded column and row handling in both directions |
| Word to PDF                  | Partial: worker lifecycle (`word-pdf-worker.qnt`)           |
| Markdown to Word             | Partial: table row padding (`markdown-table.qnt`)           |
| Markdown to PDF              | Partial: table padding and shared Word worker lifecycle     |
| Word to Markdown             | Partial: table padding (`docx-markdown-table.qnt`)          |
| PDF to Markdown              | Partial: OCR preparation lifecycle (`pdf-ocr.qnt`)          |
| PowerPoint to PDF            | Partial: slide order (`pptx-pdf.qnt`)                       |
| Video to MP3                 | Partial: worker request lifecycle (`video-mp3-worker.qnt`)  |
| Video to GIF                 | Partial: worker request lifecycle (`video-gif-worker.qnt`)  |
| Social media downloader      | Partial: proxy redirect policy (`media-redirect.qnt`)       |

The registry is `src/features/tools/registry.ts`. When the registry or models
change, update this inventory and record the precise property and bounds in
`verification/README.md`. Do not label a feature fully verified merely because
it shares a component or an abstract model with another feature.
