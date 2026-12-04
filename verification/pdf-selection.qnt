// Bounded abstraction of parsePageSelection / parsePageRanges in ranges.ts.
// A token is either syntactically malformed or an already-decoded pair of
// integer endpoints; singleton syntax is represented by equal endpoints.
// Blank means input.trim() is empty. Otherwise, empty comma-separated parts
// have already been discarded, leaving 0..3 tokens. Endpoint values 0..4,
// page counts 1..3, and a reduced range limit of 2 exercise all checks.
// The real MAX_SPLIT_OUTPUTS is 500. No string/number parser is modeled.
module pdf_selection {
  type Token = { start: int, end: int, syntax: bool }
  type State = {
    blank: bool, count: int, total: int, a: Token, b: Token, c: Token,
    phase: str, cursor: int, pages: List[int]
  }
  var s: State

  pure def valid(t: Token, total: int): bool =
    t.syntax and t.start >= 1 and t.end <= total and t.start <= t.end

  pure def covers(t: Token, p: int): bool = t.start <= p and p <= t.end

  def accepted: bool = s.blank or (
    s.count >= 1 and s.count <= 2 and valid(s.a, s.total) and
    (s.count < 2 or valid(s.b, s.total)) and
    (s.count < 3 or valid(s.c, s.total))
  )

  def selected(p: int): bool = s.blank or
    (s.count >= 1 and covers(s.a, p)) or
    (s.count >= 2 and covers(s.b, p)) or
    (s.count >= 3 and covers(s.c, p))

  action init = {
    nondet blank = Set(true, false).oneOf()
    nondet count = Set(0, 1, 2, 3).oneOf()
    nondet total = Set(1, 2, 3).oneOf()
    nondet aStart = Set(0, 1, 2, 3, 4).oneOf()
    nondet aEnd = Set(0, 1, 2, 3, 4).oneOf()
    nondet bStart = Set(0, 1, 2, 3, 4).oneOf()
    nondet bEnd = Set(0, 1, 2, 3, 4).oneOf()
    nondet cStart = Set(0, 1, 2, 3, 4).oneOf()
    nondet cEnd = Set(0, 1, 2, 3, 4).oneOf()
    nondet aSyntax = Set(true, false).oneOf()
    nondet bSyntax = Set(true, false).oneOf()
    nondet cSyntax = Set(true, false).oneOf()
    s' = { blank: blank, count: count, total: total,
      a: { start: aStart, end: aEnd, syntax: aSyntax },
      b: { start: bStart, end: bEnd, syntax: bSyntax },
      c: { start: cStart, end: cEnd, syntax: cSyntax },
      phase: "validate", cursor: 1, pages: [] }
  }

  // Atomic parse/validation; errors have no partial result.
  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (s.blank) "expand"
      else if (s.count == 0 or s.count > 2 or
        not(s.a.syntax) or s.a.start < 1 or s.a.end < 1 or
        s.a.start > s.total or s.a.end > s.total or s.a.start > s.a.end or
        (s.count >= 2 and (not(s.b.syntax) or s.b.start < 1 or s.b.end < 1 or
          s.b.start > s.total or s.b.end > s.total or s.b.start > s.b.end)))
        "error" else "expand"),
  }

  // Scan the bounded page universe in increasing order. This abstracts the
  // implementation's range expansion, Set deduplication, and numeric sort.
  action expand = all {
    s.phase == "expand", s.cursor <= s.total,
    s' = s.with("pages", if (s.blank or
      (s.count >= 1 and s.a.start <= s.cursor and s.cursor <= s.a.end) or
      (s.count >= 2 and s.b.start <= s.cursor and s.cursor <= s.b.end))
      s.pages.append(s.cursor) else s.pages)
      .with("cursor", s.cursor + 1)
      .with("phase", if (s.cursor == s.total) "done" else "expand"),
  }

  action step = any {
    validate, expand,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  // Independently specify the expected prefix of the sorted page universe.
  def expectedPrefix: List[int] = List(1, 2, 3).foldl(List(), (acc, p) =>
    if (p <= s.total and p < s.cursor and selected(p)) acc.append(p) else acc)

  def expectedAll: List[int] = List(1, 2, 3).foldl(List(), (acc, p) =>
    if (p <= s.total and selected(p)) acc.append(p) else acc)

  val validationCorrect = s.phase == "validate" or
    ((s.phase == "error") == not(accepted))
  val prefixCorrect = s.phase == "error" or s.pages == expectedPrefix
  val completeCorrect = s.phase != "done" or
    s.pages == expectedAll
  val errorHasNoPages = s.phase != "error" or s.pages == []

  // Deliberately false: overlapping ranges need not contribute disjoint pages.
  val negativeDisjoint = s.phase != "done" or s.blank or s.count != 2 or
    s.pages.length() == (s.a.end - s.a.start + 1) + (s.b.end - s.b.start + 1)
}
