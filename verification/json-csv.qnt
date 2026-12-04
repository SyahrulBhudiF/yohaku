// A bounded CSV-to-JSON table contract, after CSV lexing and blank-row removal.
// One surviving header has one or two cells, drawn from the six tokens in init;
// there are up to two surviving data rows, drawn independently from rows below.
// A width-zero slot denotes an absent/filtered row. We assume parsing succeeds,
// and do not model no header, malformed quoting, BOMs, the lexical parser,
// serialization, JSON-to-CSV, arbitrary strings, or JS object semantics.
// normalize models trimming only for the listed tokens. Positional outputs for
// absent slots are placeholders, not records. No TS or roundtrip proof is claimed.
//
// With JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre and $JAVA_HOME/bin on PATH:
// pnpm exec quint verify verification/json-csv.qnt --main json_csv --invariants rejectionContract headerContract recordContract --max-steps 2
// Negative control (expected counterexample):
// pnpm exec quint verify verification/json-csv.qnt --main json_csv --invariant negativeNoEmptyPadding --max-steps 2
module json_csv {
  // Width zero represents no surviving row. Widths 1..3 are nonblank rows;
  // cells beyond the width are immaterial. This finite set includes a blank
  // first cell, a short row, a full row, and an over-wide row.
  pure val rows = Set(
    { width: 0, a: "", b: "", c: "" },
    { width: 1, a: "x", b: "", c: "" },
    { width: 2, a: "x", b: "", c: "" },
    { width: 2, a: "", b: "x", c: "" },
    { width: 2, a: "x", b: "x", c: "" },
    { width: 3, a: "x", b: "", c: "" },
    { width: 3, a: "", b: "", c: "x" }
  )
  type Row = { width: int, a: str, b: str, c: str }
  pure def normalize(raw: str, index: int): str =
    if (raw == "" or raw == " ")
      if (index == 1) "column_1" else "column_2"
    else if (raw == " a ") "a" else raw

  var width: int
  var h1: str
  var h2: str
  var r1: Row
  var r2: Row
  var phase: str
  var outcome: str
  var key1: str
  var key2: str
  var count: int
  var out1a: str
  var out1b: str
  var out2a: str
  var out2b: str

  action init = {
    nondet w = Set(1, 2).oneOf()
    nondet a = Set("", " ", "a", " a ", "column_1", "column_2").oneOf()
    nondet b = Set("", " ", "a", " a ", "column_1", "column_2").oneOf()
    nondet first = rows.oneOf()
    nondet second = rows.oneOf()
    all {
      // parseRows discards all-empty rows before the header is selected.
      a != "" or (w == 2 and b != ""),
      width' = w, h1' = a, h2' = b, r1' = first, r2' = second,
      phase' = "ready", outcome' = "pending", key1' = "", key2' = "",
      count' = 0, out1a' = "", out1b' = "", out2a' = "", out2b' = "",
    }
  }

  action convert = all {
    phase == "ready",
    phase' = "done",
    width' = width, h1' = h1, h2' = h2, r1' = r1, r2' = r2,
    key1' = normalize(h1, 1),
    key2' = if (width == 2) normalize(h2, 2) else "",
    if (width == 2 and normalize(h1, 1) == normalize(h2, 2)) all {
      outcome' = "duplicate", count' = 0,
      out1a' = "", out1b' = "", out2a' = "", out2b' = "",
    } else if (r1.width > width or r2.width > width) all {
      outcome' = "wide", count' = 0,
      out1a' = "", out1b' = "", out2a' = "", out2b' = "",
    } else all {
      outcome' = "ok",
      count' = (if (r1.width > 0) 1 else 0) + (if (r2.width > 0) 1 else 0),
      out1a' = r1.a, out1b' = if (r1.width >= 2) r1.b else "",
      out2a' = r2.a, out2b' = if (r2.width >= 2) r2.b else "",
    },
  }

  action step = any {
    convert,
    all {
      phase == "done",
      phase' = phase, outcome' = outcome, width' = width, h1' = h1, h2' = h2,
      r1' = r1, r2' = r2, key1' = key1, key2' = key2, count' = count,
      out1a' = out1a, out1b' = out1b, out2a' = out2a, out2b' = out2b,
    },
  }

  // Duplicate normalized headers are rejected before over-wide data rows.
  val rejectionContract = phase != "done" or
    (if (width == 2 and normalize(h1, 1) == normalize(h2, 2)) outcome == "duplicate"
    else if (r1.width > width or r2.width > width) outcome == "wide"
    else outcome == "ok")
  val headerContract = phase != "done" or
    (key1 == normalize(h1, 1) and key2 == (if (width == 2) normalize(h2, 2) else "") and
     (outcome != "ok" or width == 1 or key1 != key2))
  val recordContract = phase != "done" or outcome != "ok" or all {
    count == (if (r1.width > 0) 1 else 0) + (if (r2.width > 0) 1 else 0),
    out1a == r1.a, out2a == r2.a,
    out1b == (if (r1.width >= 2) r1.b else ""),
    out2b == (if (r2.width >= 2) r2.b else ""),
  }

  // Deliberately false: short rows are padded with empty strings, not "x".
  val negativeNoEmptyPadding = phase != "done" or outcome != "ok" or
    width != 2 or r1.width != 1 or out1b == "x"

  // Reachability witnesses prevent the interesting paths being vacuous.
  val sawShortRow = phase == "done" and outcome == "ok" and width == 2 and r1.width == 1
  val sawDuplicate = phase == "done" and outcome == "duplicate"
  val sawWide = phase == "done" and outcome == "wide"
}
