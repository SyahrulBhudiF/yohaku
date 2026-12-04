// Models the table branch of createMarkdownDocument after parseMarkdown has
// split, trimmed, and filtered separator rows. Two surviving rows, each 1..3
// cells, are chosen independently from the representative rows below. Cell
// strings are abstract: "x" stands for any nonempty cell. The wider row may
// be either the header or body. The separator line itself is not an output row.
// This excludes tables with zero surviving rows (possible when every parsed row
// is a separator), other row counts, Markdown syntax and inline parsing, DOCX
// serialization/rendering, and the actual TypeScript and docx library. Empty
// cells model the text passed to inline parsing, not the resulting TextRuns.
// Markdown-to-PDF also calls createMarkdownDocument before Word-to-PDF conversion;
// this model does not cover that conversion or its output.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/markdown-table.qnt --main markdown_table --server-endpoint localhost:8861 --invariants rectangular preservesCells --max-steps 2
// Negative control (expected counterexample, body shorter than header):
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/markdown-table.qnt --main markdown_table --server-endpoint localhost:8861 --invariant negativeNoPadding --max-steps 2
module markdown_table {
  type Row = { width: int, a: str, b: str, c: str }
  pure val rows = Set(
    { width: 1, a: "x", b: "", c: "" },
    { width: 2, a: "x", b: "", c: "" },
    { width: 2, a: "", b: "x", c: "" },
    { width: 3, a: "x", b: "", c: "x" },
    { width: 3, a: "", b: "x", c: "" }
  )

  var first: Row
  var second: Row
  var phase: str
  var width: int
  var outFirst: Row
  var outSecond: Row

  pure def padded(row: Row, w: int): Row = {
    width: w,
    a: row.a,
    b: if (row.width > 1) row.b else "",
    c: if (row.width > 2) row.c else "",
  }

  action init = {
    nondet a = rows.oneOf()
    nondet b = rows.oneOf()
    all {
      first' = a, second' = b, phase' = "ready", width' = 0,
      outFirst' = { width: 0, a: "", b: "", c: "" },
      outSecond' = { width: 0, a: "", b: "", c: "" },
    }
  }

  action step = any {
    all {
      phase == "ready", phase' = "done", first' = first, second' = second,
      width' = if (first.width > second.width) first.width else second.width,
      outFirst' = padded(first, if (first.width > second.width) first.width else second.width),
      outSecond' = padded(second, if (first.width > second.width) first.width else second.width),
    },
    all {
      phase == "done", phase' = phase, first' = first, second' = second,
      width' = width, outFirst' = outFirst, outSecond' = outSecond,
    },
  }

  // Output retains both rows and each has the maximum input width.
  val rectangular = phase != "done" or all {
    width >= first.width, width >= second.width,
    width == first.width or width == second.width,
    outFirst.width == width, outSecond.width == width,
  }
  // Existing cells stay in position; missing cells are empty. Slots beyond
  // output width are placeholders and not part of the modeled output row.
  val preservesCells = phase != "done" or all {
    outFirst.a == first.a, outSecond.a == second.a,
    width < 2 or outFirst.b == (if (first.width >= 2) first.b else ""),
    width < 2 or outSecond.b == (if (second.width >= 2) second.b else ""),
    width < 3 or outFirst.c == (if (first.width >= 3) first.c else ""),
    width < 3 or outSecond.c == (if (second.width >= 3) second.c else ""),
  }
  // Deliberately false: a short body is padded, not left at its input width.
  val negativeNoPadding = phase != "done" or outSecond.width == second.width
}
