// Bounded pagination abstraction of packages/xlsx-pdf-core/src/layout.rs
// and SheetData::data_rows in model.rs. This is not executable Rust.
//
// pageHeight is in hundredths of a point, chosen from all four supported
// page-size/orientation heights. cols covers zero and both sides of each font
// threshold, plus the parser's maximum. rowCount ranges from 0 through 151;
// header is independent. This deliberately includes zero-row SheetData that
// parse_workbook normally discards. One initial state represents one sheet;
// step stutters. The checker quantifies over the full Cartesian product.
//
// rowHeight, offsets and capacities are computed with exact integer arithmetic
// in hundredths of a point. Rust uses f32 for page dimensions and capacity
// calculations; this model does not prove identical floating-point behavior.
// The integer division here is floor because all operands are nonnegative.
// It models per-sheet pagination only, not parsing, actual row content,
// rendering, page limits across sheets, errors, widths, or Rust/WASM execution.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH \
//   pnpm exec quint verify verification/xlsx-pdf-layout.qnt --main xlsx_pdf_layout \
//   --invariants pagination --max-steps 1 --server-endpoint localhost:8841
// Run negativeControl separately; it must produce a counterexample.
module xlsx_pdf_layout {
  var pageHeight: int
  var cols: int
  var rowCount: int
  var header: bool

  action init = {
    nondet h = Set(59528, 61200, 79200, 84189).oneOf()
    nondet c = Set(0, 1, 10, 11, 16, 17, 1024).oneOf()
    nondet r = 0.to(151).oneOf()
    nondet hasHeader = Set(true, false).oneOf()
    all { pageHeight' = h, cols' = c, rowCount' = r, header' = hasHeader }
  }

  action step = all {
    pageHeight' = pageHeight, cols' = cols, rowCount' = rowCount, header' = header
  }

  // layout.rs: cols.max(1), font thresholds, table offset and margin.
  val effectiveCols = if (cols < 1) 1 else cols
  val fontSize = if (effectiveCols <= 10) 750 else if (effectiveCols <= 16) 650 else 550
  val rowHeight = fontSize + 500
  val rawCapacity = (pageHeight - 5200 - 2800) / rowHeight
  val rowsCapacity = if (rawCapacity < 1) 1 else rawCapacity
  val headerRows = if (header) 1 else 0
  val afterHeader = if (rowsCapacity < headerRows) 0 else rowsCapacity - headerRows
  val dataPerPage = if (afterHeader < 1) 1 else afterHeader
  val dataRows = if (rowCount < headerRows) 0 else rowCount - headerRows
  val pages = if (dataRows == 0) 1 else (dataRows + dataPerPage - 1) / dataPerPage

  // Enough pages for every data row, and no unnecessary final page except
  // for the deliberate one-page empty-sheet case.
  val pagination = dataPerPage >= 1 and pages >= 1 and
    pages * dataPerPage >= dataRows and
    (dataRows == 0 implies pages == 1) and
    (dataRows > 0 implies (pages - 1) * dataPerPage < dataRows)

  // Mutant: floor division instead of div_ceil, keeping the empty case.
  val badPages = if (dataRows == 0) 1 else dataRows / dataPerPage
  val negativeControl = badPages >= 1 and badPages * dataPerPage >= dataRows
}
