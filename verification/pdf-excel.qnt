// Bounded abstraction of the per-page column widths in
// src/features/pdf-to-excel/workbook.ts. Two dense rows have independently
// chosen 0..3 cells. Cell lengths are UTF-16 code-unit counts selected from
// {0, 9, 10, 11, 45, 46, 47, 60}, spanning the default and cap boundaries.
// Slots beyond each row's length are ignored. -1 represents a missing column,
// not a zero-width column; trailing missing columns do not appear in !cols.
// One step processes a row, then stutters. Two steps cover both rows.
// The property applies to every processed prefix, independently specifying
// presence, lower bounds and a witness for each emitted capped maximum.
// It assumes dense cell arrays and valid text strings. It excludes sparse arrays,
// other row counts and lengths, actual extraction, cell contents, sheet names,
// XLSX serialization and JavaScript execution. This verifies the model only.
//
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/pdf-excel.qnt --main pdf_excel --server-endpoint localhost:8873 --invariant widthContract --max-steps 2
// Negative control: omit the 48 cap (expect a counterexample, not a tool error).
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/pdf-excel.qnt --main pdf_excel --server-endpoint localhost:8873 --invariant negativeUncapped --max-steps 2
module pdf_excel {
  pure val lengths = Set(0, 9, 10, 11, 45, 46, 47, 60)
  type Row = { count: int, cells: List[int] }
  var rows: List[Row]
  var cursor: int
  var widths: List[int]

  action init = {
    nondet n = Set(0, 1, 2, 3).oneOf()
    nondet m = Set(0, 1, 2, 3).oneOf()
    nondet a = lengths.oneOf()
    nondet b = lengths.oneOf()
    nondet c = lengths.oneOf()
    nondet d = lengths.oneOf()
    nondet e = lengths.oneOf()
    nondet f = lengths.oneOf()
    all {
      rows' = List({ count: n, cells: List(a, b, c) }, { count: m, cells: List(d, e, f) }),
      cursor' = 0, widths' = List(-1, -1, -1),
    }
  }

  pure def update(row, widths, i) =
    if (i >= row.count) widths.nth(i)
    else {
      val previous = if (widths.nth(i) < 0) 12 else widths.nth(i)
      val padded = row.cells.nth(i) + 2
      if (previous > padded) previous else padded
    }

  action step = if (cursor < 2) all {
    rows' = rows,
    cursor' = cursor + 1,
    widths' = List(update(rows.nth(cursor), widths, 0),
      update(rows.nth(cursor), widths, 1), update(rows.nth(cursor), widths, 2)),
  } else all { rows' = rows, cursor' = cursor, widths' = widths }

  pure def cap(w) = if (w > 48) 48 else w

  // A column is present exactly when at least one processed row contains it.
  // Its width is the least value >= 12 and >= each capped padded cell:
  // the witness clause independently rules out an unnecessarily large width.
  val widthContract = 0.to(2).forall(i => {
    val present = 0.to(1).exists(r => r < cursor and i < rows.nth(r).count)
    val out = if (widths.nth(i) < 0) -1 else cap(widths.nth(i))
    if (not(present)) out == -1
    else all {
      out >= 12, out <= 48,
      0.to(1).forall(r => r >= cursor or i >= rows.nth(r).count or
        out >= cap(rows.nth(r).cells.nth(i) + 2)),
      out == 12 or 0.to(1).exists(r => r < cursor and i < rows.nth(r).count and
        out == cap(rows.nth(r).cells.nth(i) + 2)),
    }
  })

  // Deliberately claim the uncapped internal width is always a valid output.
  val negativeUncapped = 0.to(2).forall(i => widths.nth(i) <= 48)
}
