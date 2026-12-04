// Abstracts markdownForTable after regex extraction and paragraph conversion.
// There are 0..2 matched rows, each with 0..2 matched cells. Each existing
// cell is one of "", "x", "y"; unused slots are placeholders. The model
// represents lines as tagged sequences of cells, not serialized strings.
// A zero-cell row is still a row: it and its separator serialize as "|  |".
// No XML/ZIP parsing, namespaces, nested tables, paragraph/run handling,
// escaping, literal Markdown serialization, downstream Markdown parsing,
// or TypeScript execution is modeled. Cells may contain arbitrary Markdown in
// reality; these tokens do not capture pipes, newlines, or formatting behavior.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/docx-markdown-table.qnt --main docx_markdown_table --server-endpoint localhost:8867 --invariants widthContract rowContract paddingContract separatorContract --max-steps 2
// Negative control (expected counterexample): same command with
// --invariant negativeNoPadding instead of --invariants and its names.
module docx_markdown_table {
  type Row = { width: int, a: str, b: str }
  type Line = { kind: str, width: int, a: str, b: str }

  pure def max(a: int, b: int): int = if (a > b) a else b
  pure def cell(row: Row, i: int): str =
    if (i >= row.width) "" else if (i == 0) row.a else row.b
  pure def line(row: Row, width: int): Line = {
    kind: "row", width: width,
    a: if (width > 0) cell(row, 0) else "",
    b: if (width > 1) cell(row, 1) else "",
  }
  pure def separator(width: int): Line = {
    kind: "separator", width: width,
    a: if (width > 0) "---" else "",
    b: if (width > 1) "---" else "",
  }
  pure val none = { kind: "none", width: 0, a: "", b: "" }

  var count: int
  var first: Row
  var second: Row
  var phase: str
  var width: int
  var lineCount: int
  var header: Line
  var sep: Line
  var body: Line

  action init = {
    nondet n = Set(0, 1, 2).oneOf()
    nondet w1 = Set(0, 1, 2).oneOf()
    nondet w2 = Set(0, 1, 2).oneOf()
    nondet a = Set("", "x", "y").oneOf()
    nondet b = Set("", "x", "y").oneOf()
    nondet c = Set("", "x", "y").oneOf()
    nondet d = Set("", "x", "y").oneOf()
    all {
      count' = n, first' = { width: w1, a: a, b: b },
      second' = { width: w2, a: c, b: d }, phase' = "ready",
      width' = 0, lineCount' = 0, header' = none, sep' = none, body' = none,
    }
  }

  action step = any {
    all {
      phase == "ready", phase' = "done", count' = count,
      first' = first, second' = second,
      width' = if (count == 0) 0 else if (count == 1) first.width else max(first.width, second.width),
      lineCount' = if (count == 0) 0 else count + 1,
      header' = if (count == 0) none else line(first, if (count == 1) first.width else max(first.width, second.width)),
      sep' = if (count == 0) none else separator(if (count == 1) first.width else max(first.width, second.width)),
      body' = if (count < 2) none else line(second, max(first.width, second.width)),
    },
    all {
      phase == "done", phase' = phase, count' = count, first' = first,
      second' = second, width' = width, lineCount' = lineCount,
      header' = header, sep' = sep, body' = body,
    },
  }

  val widthContract = phase != "done" or
    (if (count == 0) width == 0 else all {
      width >= first.width, count < 2 or width >= second.width,
      width == first.width or (count == 2 and width == second.width),
    })
  val rowContract = phase != "done" or all {
    lineCount == (if (count == 0) 0 else count + 1),
    if (count == 0) header == none else header.kind == "row" and header.width == width,
    if (count < 2) body == none else body.kind == "row" and body.width == width,
  }
  val paddingContract = phase != "done" or count == 0 or all {
    width < 1 or header.a == (if (first.width > 0) first.a else ""),
    width < 2 or header.b == (if (first.width > 1) first.b else ""),
    count < 2 or width < 1 or body.a == (if (second.width > 0) second.a else ""),
    count < 2 or width < 2 or body.b == (if (second.width > 1) second.b else ""),
  }
  val separatorContract = phase != "done" or
    (if (count == 0) sep == none else all {
      sep.kind == "separator", sep.width == width,
      if (width > 0) sep.a == "---" else sep.a == "",
      if (width > 1) sep.b == "---" else sep.b == "",
    })
  // False when a later row is wider than the header.
  val negativeNoPadding = phase != "done" or count != 2 or header.width == first.width
}
