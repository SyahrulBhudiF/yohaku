# Feature verification inventory

Every row names a public tool from `src/features/tools/registry.ts`. Coverage is
**partial**: only the named abstract properties are checked, not the feature or
its TypeScript implementation as a whole. See [contracts.md](contracts.md) for
the separate, executable implementation contracts for every tool.

| Registry ID               | Checked properties and models                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `qr-code`                 | QR generator input and format gates (`qr-code.qnt`)                                                                           |
| `barcode`                 | EAN/UPC checksum arithmetic (`barcode.qnt`)                                                                                   |
| `image-convert`           | Batch scheduling and output names (`image-batch.qnt`, `batch-names.qnt`)                                                      |
| `svg-to-image`            | Abstract validation gates (`svg-raster.qnt`)                                                                                  |
| `image-compress`          | Batch scheduling and output names (`image-batch.qnt`, `batch-names.qnt`)                                                      |
| `image-batch-compress`    | Batch scheduling and output names (`image-batch.qnt`, `batch-names.qnt`)                                                      |
| `image-resize`            | Finite crop bounds (`image-crop.qnt`)                                                                                         |
| `image-to-text`           | OCR bitmap lifecycle (`image-ocr.qnt`)                                                                                        |
| `favicon-generator`       | ICO entry layout (`favicon-ico.qnt`)                                                                                          |
| `image-watermark`         | Fixed anchor geometry (`image-watermark.qnt`)                                                                                 |
| `image-metadata-cleaner`  | Abstract part filtering (`image-metadata.qnt`)                                                                                |
| `image-to-pdf`            | Ideal layout geometry (`image-pdf-layout.qnt`)                                                                                |
| `image-remove-background` | Pre-feather flood fill (`background-mask.qnt`)                                                                                |
| `pdf-merge`               | Page grouping (`pdf-page-runs.qnt`)                                                                                           |
| `pdf-compress`            | Validation and call order (`pdf-compress.qnt`)                                                                                |
| `pdf-extract`             | Bounded page selection (`pdf-selection.qnt`)                                                                                  |
| `pdf-split`               | Selected ranges and names (`pdf-split.qnt`)                                                                                   |
| `pdf-reorganize`          | Bounded page edits (`pdf-reorganize.qnt`)                                                                                     |
| `pdf-protect`             | Validation and arguments (`pdf-protect.qnt`)                                                                                  |
| `pdf-to-image`            | Bounded page selection (`pdf-selection.qnt`)                                                                                  |
| `pdf-to-word`             | Paragraph and page-break mapping (`pdf-word.qnt`)                                                                             |
| `pdf-to-excel`            | Column widths (`pdf-excel.qnt`)                                                                                               |
| `pdf-sign`                | Idealized placement bounds (`pdf-sign.qnt`)                                                                                   |
| `pdf-annotate`            | Page selection and rotated display-space placement shared by numbers and watermarks (`pdf-selection.qnt`, `pdf-annotate.qnt`) |
| `pdf-form-fill`           | Required, length, and choice validation gates before saving field values (`pdf-form-fill.qnt`)                                |
| `pdf-form-flatten`        | Input gates, removal of editable fields, and page-count preservation (`pdf-form-flatten.qnt`)                                 |
| `excel-to-pdf`            | Sheet pagination (`xlsx-pdf-layout.qnt`)                                                                                      |
| `csv-excel`               | Validation and sheet choice (`csv-excel.qnt`)                                                                                 |
| `json-csv`                | Bounded column and row handling in both directions (`json-csv.qnt`, `json-to-csv.qnt`)                                        |
| `word-to-pdf`             | Worker lifecycle (`word-pdf-worker.qnt`)                                                                                      |
| `markdown-to-word`        | Table row padding (`markdown-table.qnt`)                                                                                      |
| `markdown-to-pdf`         | Table padding and shared Word worker lifecycle (`markdown-table.qnt`, `word-pdf-worker.qnt`)                                  |
| `word-to-markdown`        | Table padding (`docx-markdown-table.qnt`)                                                                                     |
| `pdf-to-markdown`         | OCR preparation lifecycle (`pdf-ocr.qnt`)                                                                                     |
| `powerpoint-to-pdf`       | Slide order (`pptx-pdf.qnt`)                                                                                                  |
| `video-to-mp3`            | Worker request lifecycle (`video-mp3-worker.qnt`)                                                                             |
| `video-to-gif`            | Worker request lifecycle (`video-gif-worker.qnt`)                                                                             |
| `social-media-downloader` | Proxy redirect policy (`media-redirect.qnt`)                                                                                  |

When the registry or models change, update this inventory and record the precise
property, assumptions, and bounds in [README.md](README.md). The coverage test
checks the registry IDs and verifies that every referenced model is in the CI
suite; it cannot judge whether the cited model really covers the stated property.
