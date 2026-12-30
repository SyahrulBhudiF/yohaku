# Feature verification inventory

Every row names a public tool from `src/features/tools/registry.ts`. Coverage is
**partial**: only the named abstract properties are checked, not the feature or
its TypeScript implementation as a whole. See [contracts.md](contracts.md) for
the separate, executable implementation contracts for every tool.

| Registry ID               | Checked properties and models                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `qr-code`                 | QR generator input and format gates (`qr-code.spock`)                                                                             |
| `barcode`                 | EAN/UPC checksum arithmetic (`barcode.spock`)                                                                                     |
| `image-convert`           | Batch scheduling and output names (`image-batch.spock`, `batch-names.spock`)                                                      |
| `svg-to-image`            | Abstract validation gates (`svg-raster.spock`)                                                                                    |
| `image-compress`          | Batch scheduling and output names (`image-batch.spock`, `batch-names.spock`)                                                      |
| `image-batch-compress`    | Batch scheduling and output names (`image-batch.spock`, `batch-names.spock`)                                                      |
| `image-resize`            | Finite crop bounds (`image-crop.spock`)                                                                                           |
| `image-to-text`           | OCR bitmap lifecycle (`image-ocr.spock`)                                                                                          |
| `favicon-generator`       | ICO entry layout (`favicon-ico.spock`)                                                                                            |
| `image-watermark`         | Fixed anchor geometry (`image-watermark.spock`)                                                                                   |
| `image-metadata-cleaner`  | Abstract part filtering (`image-metadata.spock`)                                                                                  |
| `image-to-pdf`            | Ideal layout geometry (`image-pdf-layout.spock`)                                                                                  |
| `image-remove-background` | Pre-feather flood fill (`background-mask.spock`)                                                                                  |
| `pdf-merge`               | Page grouping (`pdf-page-runs.spock`)                                                                                             |
| `pdf-compress`            | Validation and call order (`pdf-compress.spock`)                                                                                  |
| `pdf-extract`             | Bounded page selection (`pdf-selection.spock`)                                                                                    |
| `pdf-split`               | Selected ranges and names (`pdf-split.spock`)                                                                                     |
| `pdf-reorganize`          | Bounded page edits (`pdf-reorganize.spock`)                                                                                       |
| `pdf-protect`             | Validation and arguments (`pdf-protect.spock`)                                                                                    |
| `pdf-to-image`            | Bounded page selection (`pdf-selection.spock`)                                                                                    |
| `pdf-to-word`             | Paragraph and page-break mapping (`pdf-word.spock`)                                                                               |
| `pdf-to-excel`            | Column widths (`pdf-excel.spock`)                                                                                                 |
| `pdf-sign`                | Idealized placement bounds (`pdf-sign.spock`)                                                                                     |
| `pdf-annotate`            | Page selection and rotated display-space placement shared by numbers and watermarks (`pdf-selection.spock`, `pdf-annotate.spock`) |
| `pdf-form-fill`           | Required, length, and choice validation gates before saving field values (`pdf-form-fill.spock`)                                  |
| `pdf-form-flatten`        | Input gates, removal of editable fields, and page-count preservation (`pdf-form-flatten.spock`)                                   |
| `excel-to-pdf`            | Sheet pagination (`xlsx-pdf-layout.spock`)                                                                                        |
| `csv-excel`               | Validation and sheet choice (`csv-excel.spock`)                                                                                   |
| `json-csv`                | Bounded column and row handling in both directions (`json-csv.spock`, `json-to-csv.spock`)                                        |
| `word-to-pdf`             | Worker lifecycle (`word-pdf-worker.spock`)                                                                                        |
| `markdown-to-word`        | Table row padding (`markdown-table.spock`)                                                                                        |
| `markdown-to-pdf`         | Table padding and shared Word worker lifecycle (`markdown-table.spock`, `word-pdf-worker.spock`)                                  |
| `word-to-markdown`        | Table padding (`docx-markdown-table.spock`)                                                                                       |
| `pdf-to-markdown`         | OCR preparation lifecycle (`pdf-ocr.spock`)                                                                                       |
| `powerpoint-to-pdf`       | Slide order (`pptx-pdf.spock`)                                                                                                    |
| `video-to-mp3`            | Worker request lifecycle (`video-mp3-worker.spock`)                                                                               |
| `video-to-gif`            | Worker request lifecycle (`video-gif-worker.spock`)                                                                               |
| `social-media-downloader` | Proxy redirect policy (`media-redirect.spock`)                                                                                    |

When the registry or models change, update this inventory and record the precise
property, assumptions, and bounds in [README.md](README.md). The coverage test
checks the registry IDs and verifies that every referenced model is in the CI
suite; it cannot judge whether the cited model really covers the stated property.
