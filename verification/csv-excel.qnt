// Abstract one conversion or sheet-listing call in csv-excel/process.ts.
// File suffix/MIME recognition is represented by independent booleans: either,
// both, or neither may match. Sizes cover 0, 1, the 20 MiB limit and limit+1.
// Workbook names are ordered lists of length 0..2 from "", "A", "B";
// duplicates and empty names are included even if a real library rejects them.
// Requested sheet is absent, empty, A, B, or Z (not present in any workbook).
// Worksheet lookup is independently present/absent for A and B. Library read,
// write/export and output-schema validation can independently fail. Listing
// assumes the returned SheetNames is an array of strings and thus passes its
// schema; malformed library results are outside this model.
// Success abstracts bytes, MIME, filenames and content; no XLSX library,
// parsing, JavaScript, or TypeScript correctness is established.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre; export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
// pnpm exec quint verify verification/csv-excel.qnt --main csv_excel --server-endpoint localhost:19863 --invariants validationContract directionContract selectionContract --max-steps 2
// Negative control (expected counterexample):
// pnpm exec quint verify verification/csv-excel.qnt --main csv_excel --server-endpoint localhost:19863 --invariant negativeUnknownRejected --max-steps 2
module csv_excel {
  type Book = { count: int, first: str, second: str }
  pure val books = Set(
    { count: 0, first: "", second: "" },
    { count: 1, first: "", second: "" },
    { count: 1, first: "A", second: "" },
    { count: 1, first: "B", second: "" },
    { count: 2, first: "", second: "A" },
    { count: 2, first: "A", second: "" },
    { count: 2, first: "A", second: "A" },
    { count: 2, first: "A", second: "B" },
    { count: 2, first: "B", second: "A" }
  )
  var op: str
  var mode: str
  var fileSize: int
  var csv: bool
  var excel: bool
  var book: Book
  var request: str
  var hasA: bool
  var hasB: bool
  var readOk: bool
  var writeOk: bool
  var schemaOk: bool
  var phase: str
  var outcome: str
  var chosen: str

  pure def member(b: Book, s: str): bool =
    (b.count >= 1 and b.first == s) or (b.count == 2 and b.second == s)
  pure def selected(b: Book, s: str): str =
    if (s != "absent" and s != "" and member(b, s)) s
    else if (b.count > 0) b.first else ""
  pure def present(s: str, a: bool, b: bool): bool =
    if (s == "A") a else if (s == "B") b else false

  action init = {
    nondet operation = Set("convert", "list").oneOf()
    nondet direction = Set("csv-to-excel", "excel-to-csv").oneOf()
    nondet bytes = Set(0, 1, 20971520, 20971521).oneOf()
    nondet isCsv = Set(true, false).oneOf()
    nondet isExcel = Set(true, false).oneOf()
    nondet workbook = books.oneOf()
    nondet sheet = Set("absent", "", "A", "B", "Z").oneOf()
    nondet a = Set(true, false).oneOf()
    nondet b = Set(true, false).oneOf()
    nondet r = Set(true, false).oneOf()
    nondet w = Set(true, false).oneOf()
    nondet s = Set(true, false).oneOf()
    all {
      op' = operation, mode' = direction, fileSize' = bytes, csv' = isCsv, excel' = isExcel,
      book' = workbook, request' = sheet, hasA' = a, hasB' = b,
      readOk' = r, writeOk' = w, schemaOk' = s,
      phase' = "ready", outcome' = "pending", chosen' = "none",
    }
  }

  action step = all {
    op' = op, mode' = mode, fileSize' = fileSize, csv' = csv, excel' = excel,
    book' = book, request' = request, hasA' = hasA, hasB' = hasB,
    readOk' = readOk, writeOk' = writeOk, schemaOk' = schemaOk,
    if (phase == "ready") all {
      phase' = "done",
      if (fileSize == 0 or fileSize > 20971520) all {
        outcome' = "size", chosen' = "none",
      } else if ((op == "list" or mode == "excel-to-csv") and not(excel)) all {
        outcome' = "type", chosen' = "none",
      } else if (op == "convert" and mode == "csv-to-excel" and not(csv)) all {
        outcome' = "type", chosen' = "none",
      } else if (not(readOk)) all {
        outcome' = "read-failure", chosen' = "none",
      } else if (op == "list") all {
        outcome' = "listed", chosen' = "none",
      } else if (mode == "csv-to-excel") all {
        outcome' = if (not(writeOk)) "write-failure" else if (not(schemaOk)) "schema-failure" else "xlsx",
        chosen' = "none",
      } else if (selected(book, request) == "") all {
        outcome' = "no-sheet", chosen' = "none",
      } else all {
        chosen' = selected(book, request),
        outcome' = if (not(present(selected(book, request), hasA, hasB))) "missing-sheet"
          else if (not(writeOk)) "write-failure" else if (not(schemaOk)) "schema-failure" else "csv",
      },
    } else all { phase' = phase, outcome' = outcome, chosen' = chosen }
  }

  val validationContract = phase != "done" or all {
    (outcome == "size") == (fileSize == 0 or fileSize > 20971520),
    (outcome == "type") == (fileSize > 0 and fileSize <= 20971520 and
      (if (op == "list" or mode == "excel-to-csv") not(excel) else not(csv))),
  }
  val directionContract = phase != "done" or all {
    if (outcome == "listed") op == "list" and excel and readOk else true,
    if (outcome == "xlsx") op == "convert" and mode == "csv-to-excel" and csv and readOk and writeOk and schemaOk else true,
    if (outcome == "csv") op == "convert" and mode == "excel-to-csv" and excel and readOk and writeOk and schemaOk else true,
    if (outcome == "read-failure") not(readOk) else true,
  }
  // State the selected-sheet contract without using the implementation helper.
  val selectionContract = phase != "done" or op != "convert" or mode != "excel-to-csv" or
    fileSize == 0 or fileSize > 20971520 or not(excel) or not(readOk) or all {
      if (request != "absent" and request != "" and member(book, request))
        chosen == request and outcome != "no-sheet"
      else if (book.count == 0 or book.first == "")
        chosen == "none" and outcome == "no-sheet"
      else chosen == book.first and outcome != "no-sheet",
      if (chosen != "none")
        (outcome == "missing-sheet") == not(present(chosen, hasA, hasB))
      else true,
    }
  // Invalid selection is not rejected: it falls back to the first sheet.
  val negativeUnknownRejected = phase != "done" or op != "convert" or mode != "excel-to-csv" or
    request != "Z" or outcome != "csv"
}
