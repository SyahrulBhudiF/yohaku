# Formal models

Run `pnpm verify:models` to check every Spock model and its negative controls.
Spock explores the reachable states within each model's finite bounds. No Java
runtime is needed. To run one file, use `pnpm exec spock test --no-cache
apps/web/verification/pdf-selection.spock`. These checks cover the listed properties,
not entire features or the TypeScript implementation. See [coverage.md](coverage.md) for the feature-by-feature
model inventory and [contracts.md](contracts.md) for implementation contracts
and their Vitest evidence. CI checks both inventories against the public tool
registry. It verifies that the test links resolve and runs the tests; it cannot
determine whether a test's assertions justify the contract wording.

## Reviewing a model

- Link the production path and document the input domain, transition bound,
  assumptions, and exclusions. Keep states that can affect the property; do
  not replace identity with counts when the property depends on identity.
- Specify the expected property separately from the modeled action. Run a
  negative control that removes a guard or changes an outcome, and confirm
  the counterexample reaches the intended state. A passing conditional
  invariant alone does not show its trigger is reachable.
- Test important outcomes against the real implementation separately. A
  model is not a runtime test, and bounded safety is not a liveness proof.
- Add the model to this directory and update [coverage.md](coverage.md).
  `pnpm test:run` checks that public tool IDs, documented models, files, and
  the CI model suite stay in sync.

## Media proxy redirects

`media-redirect.spock` abstracts `fetchAllowedTarget` in
`apps/web/src/apis/social-media-proxy.server.ts`. A fetch may succeed, redirect to a
validated target, or redirect to a rejected target. The invariants state that
no rejected target is fetched and at most four redirects (five fetches) occur.
Spock explores all reachable states. The `unsafe_redirect` negative control
allows an invalid redirect and must produce a counterexample.
The initial target is assumed to have passed validation before the function is
called. The model assumes that validation correctly classifies URLs; it does
not model URL parsing, DNS, headers, timeouts, streaming, or real HTTP behavior.

This is a verification of the **model**, not a proof of the TypeScript code or
of the entire app. Keep the model synchronized when the redirect policy changes.
The implementation is independently exercised through
`apps/web/tests/apis/social-media-proxy.test.ts`, including rejected redirects and the
four-redirect limit; those examples are not exhaustive model-based tests.

## Image batch conversion and compression

`image-batch.spock` abstracts the Effect worker scheduling in
`apps/web/src/features/image-tools/batch-process.ts`. For three items and a worker limit
of two, it checks all modeled interleavings of start, success, and failure:
the number of running items never exceeds the limit, and each input position
belongs to exactly one of the queued, running, successful, and failed sets.
Spock explores all reachable states. The `wrong_completion` negative control
must find a counterexample when a job reports another job's outcome.

The model does not cover cancellation, defects, codecs, ZIP creation, filenames,
result order, or the actual Effect worker pool. Other batch sizes and worker
limits are not verified by this instance. Existing implementation tests in
`apps/web/tests/features/image-tools/batch-compress.test.ts` cover mixed successes and
failures, ZIP output, and duplicate filenames, but do not prove the scheduler.

`batch-names.spock` separately checks name uniqueness and first-available suffixes
for up to three already-sanitized successful outputs. It includes preexisting
suffix collisions, but does not execute TypeScript or write ZIP files. The
implementation test independently checks a numbered-name collision in a ZIP.

## PDF to Markdown OCR lifecycle

`pdf-ocr.spock` abstracts the extraction and preparation lifecycle in
`apps/web/src/features/pdf-to-markdown/process.ts` and
`apps/web/src/libs/utils/pdf/extract-text-rows.ts`. It checks preparation starts at most
once and only after a scanned page when OCR is enabled, recognition follows a
successful preparation join, and the modeled scanned-page limit stops work.
Preparation may complete or fail while extraction or rendering proceeds.

The model uses one conversion, three pages, a two-scanned-page limit, and one
page per batch; production limits are 300 scanned pages and eight per batch.
Spock checks all reachable states. The model assumes no concurrent conversion
changes the cached engine or quality. It abstracts extraction callbacks and
does not cover OCR accuracy, cleanup, cancellation, progress, or liveness.
It does not model the separate Image to Text feature.

## PDF form flattening

`pdf-form-flatten.spock` abstracts the file, byte, encryption, XFA, page, and
field-count gates in `apps/web/src/features/pdf-form-flatten/form.ts`. For the accepted
path it checks that completion removes the form fields and preserves the page
count. The negative control leaves editable fields in the output. The model
uses boolean gate summaries and one to three pages; it does not
model PDF structure, appearance streams, digital signatures, or pdf-lib. Those
observable output properties are separately tested with a generated AcroForm
and PDF.js in `apps/web/tests/features/pdf-form-flatten/process.test.ts`.

## Additional bounded models

- `barcode.spock` checks EAN-13 and UPC-A checksum arithmetic for decimal base
  digits and supplied check digits. It does not cover Code 128, image creation,
  scanning, malformed input, or the TypeScript implementation.
- `image-crop.spock` checks containment, idempotence and preservation of valid
  crop rectangles for 14,641 combinations of finite scaled-integer inputs.
  Floating-point, non-finite values and the TypeScript implementation are not
  modeled. The same finite inputs are separately exercised against TypeScript in
  `apps/web/tests/libs/utils/image-resize.test.ts`.
- `image-ocr.spock` models input gates and bitmap lifetime for one image OCR
  invocation. It assumes closing works and excludes cancellation, concurrent
  invocations, image dimensions, pixel limits and recognition accuracy. An
  implementation test checks bitmap cleanup after a simulated recognition failure.
- `image-metadata.spock` checks retained part order and removed-byte count for
  three abstract JPEG segments or PNG chunks. The retention specification is
  separate from the removal classifier; `strips_icc` catches stripping
  a JPEG ICC profile. A byte-level implementation test checks that an ICC
  segment stays intact while an unrelated APP2 segment is stripped. The model
  still assumes parts were parsed and classified into their abstract kinds.
- `background-mask.spock` checks border-connected flood fill on a 3×3 grid; RGB
  sampling, threshold calculation, feathering and Wasm execution are excluded.
- `csv-excel.spock` checks abstract validation and sheet selection for small
  workbooks. File recognition, library behavior and output contents are assumed.
- `docx-markdown-table.spock` checks padding and separator cells for up to two
  extracted rows. XML extraction, Markdown serialization and escaping are excluded.
- `json-csv.spock` checks bounded CSV-to-JSON header rejection, row widths and
  padding after lexing. It excludes CSV parsing, serialization, JSON-to-CSV,
  arbitrary strings and JavaScript object behavior.
- `json-to-csv.spock` checks first-seen column order and missing-field alignment
  for two objects with up to three already-enumerated keys. Parsing, non-string
  values, CSV escaping, JavaScript key enumeration and TypeScript execution are
  excluded. An independent implementation test checks 24 object-shape pairs.
- `pdf-selection.spock` checks validation and sorted deduplicated output for
  page counts 1–3 and up to three already-decoded tokens. The model range limit
  is two rather than 500. It does not parse strings or execute TypeScript. A
  separate implementation test covers pairs of integer ranges in those bounds.
- `pdf-split.spock` checks ordered, overlapping range outputs and unique names
  for up to three ranges, assuming qpdf returns the requested pages. Chunk mode,
  actual qpdf execution and PDF contents are excluded. A separate implementation
  test checks the text and names of actual split outputs for overlapping ranges.
- `pdf-reorganize.spock` checks page IDs, rotations and atomic save consistency
  for all reachable states of one three-page document. It assumes reorders are
  permutations, and does not model asynchronous races, failures or PDF bytes.
- `pdf-protect.spock` checks abstract file/password validation, qpdf argument
  forwarding and rejection of empty results for one invocation. It does not
  verify encryption, PDF contents, worker transport or implementation behavior.
- `pdf-compress.spock` checks abstract validation, failures, call order, password
  forwarding and result metadata for one invocation. It excludes actual PDF
  contents, qpdf execution, worker transport and compression correctness.
- `pdf-word.spock` checks paragraph order and page-break attributes for up to
  three pages, including empty pages. It does not execute TypeScript or verify
  DOCX serialization or rendered pagination.
- `pdf-excel.spock` checks default, padded and capped column widths for two dense
  rows with up to three cells. It excludes extraction, sparse arrays and XLSX
  serialization; it does not execute TypeScript.
- `pdf-sign.spock` checks idealized signature rectangle containment for four
  rotations, assuming positive page boxes and pdf-lib rotation semantics. It
  excludes floating point, PDF parsing, multiple placements and rendering.
- `pdf-annotate.spock` checks the display-space transform shared by page numbers
  and watermarks for all integer points on a 4×7 origin-zero page and four page
  rotations. `no_display_transform` detects omitting the transform. It
  excludes arbitrary page boxes, glyph metrics, watermark pattern and rotation,
  and rendered pixels. A separate test opens the actual annotated PDF with
  PDF.js and checks the number's baseline and placement for all four rotations.
- `svg-raster.spock` checks abstract file, parsing and reference-scan gates. It
  assumes the scan's classifications are correct; it does not prove the
  sanitizer detects every unsafe reference or that SVG rendering is safe.
- `favicon-ico.spock` checks bounded ICO directory offsets and payload lengths
  for up to three images; it does not model serialization or PNG validity.
- `image-pdf-layout.spock` checks idealized image placement and orientation for
  72 combinations. It uses exact rational arithmetic rather than `f32`,
  and does not check PDF rendering or the Wasm implementation.
- `pdf-page-runs.spock` checks order preservation and maximal grouping of up to
  four PDF pages from two files. It does not execute qpdf or TypeScript.
- `qr-code.spock` checks input/format gates for representative UTF-16 and UTF-8
  length boundaries. It assumes the listed byte lengths and ASCII-space trim;
  it does not verify Unicode processing, QR encoding or scanning. An independent
  test decodes a generated PNG with jsQR; worker-handler tests exercise real jsQR
  with mocked bitmap and canvas APIs, not browser decoding or resampling.
- `image-watermark.spock` checks nine fixed anchors for finite dimensions when
  the unrotated mark fits; tiled/rotated marks and actual rendering are excluded.
- `markdown-table.spock` checks rectangular rows and empty-cell padding for two
  parsed rows. Markdown parsing, formatting and DOCX/PDF serialization are not
  modeled; Markdown-to-PDF shares only this intermediate table construction.
- `xlsx-pdf-layout.spock` checks idealized single-sheet pagination across bounded
  row and column counts. It does not model floating point, parsing, widths,
  multi-sheet limits or rendering.
- `pptx-pdf.spock` checks slide selection and order for up to three decoded entries,
  assuming successful parsing and page-tree ordering; it excludes rendering.
- `word-pdf-worker.spock` checks request settlement and allocation for two worker
  generations; Markdown-to-PDF shares this path. Browser event scheduling and
  actual conversion are not proved.
- `video-gif-worker.spock` and `video-mp3-worker.spock` model two request IDs and
  two worker generations. They assume worker responses arrive asynchronously
  and progress callbacks do not throw or reenter. These are model checks, not
  proofs of browser behavior or TypeScript execution.

Image and PDF codecs, search, and substantial portions of document and media
paths have not been modeled by these checks. Their existing tests remain
independent of the formal models.
