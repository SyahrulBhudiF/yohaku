// Bounded model of validatePageRanges followed by the ranges branch of splitPdf.
// Counts 0..3, pages 1..3, endpoints 0..4; the model limit is 3, not 500.
// Tokens are decoded integers, not strings. The caller validates before split;
// splitPdf itself does not do so. Successful qpdf selections are assumed to
// return exactly the requested ascending pages; failures and bytes are omitted.
// Chunk mode delegates splitting to qpdf and is not modeled.
// Names are decimal digit encodings without the common prefix/extension. With
// these bounds a singleton's duplicate suffix can collide with a range label:
// pages-1-2.pdf can mean range 1-2 or the second copy of singleton 1.
module pdf_split {
  type Range = { start: int, end: int }
  type Output = { range: Range, pages: List[int], name: int }
  var s: { total: int, count: int, ranges: List[Range], phase: str,
    cursor: int, outputs: List[Output] }

  pure def valid(r: Range, total: int): bool =
    r.start >= 1 and r.end >= 1 and r.start <= total and r.end <= total and r.start <= r.end
  pure def base(r: Range): int = if (r.start == r.end) r.start else r.start * 10 + r.end
  pure def candidate(r: Range, suffix: int): int =
    if (suffix == 1) base(r) else base(r) * 10 + suffix
  pure def taken(outputs: List[Output], name: int): bool =
    outputs.indices().exists(i => outputs.nth(i).name == name)
  // At most two names are already taken, so one of these three is free.
  pure def chooseName(outputs: List[Output], r: Range): int =
    if (not(taken(outputs, candidate(r, 1)))) candidate(r, 1)
    else if (not(taken(outputs, candidate(r, 2)))) candidate(r, 2)
    else candidate(r, 3)

  action init = {
    nondet total = Set(1, 2, 3).oneOf()
    nondet count = Set(0, 1, 2, 3).oneOf()
    nondet a = Set(0, 1, 2, 3, 4).oneOf()
    nondet b = Set(0, 1, 2, 3, 4).oneOf()
    nondet c = Set(0, 1, 2, 3, 4).oneOf()
    nondet d = Set(0, 1, 2, 3, 4).oneOf()
    nondet e = Set(0, 1, 2, 3, 4).oneOf()
    nondet f = Set(0, 1, 2, 3, 4).oneOf()
    s' = { total: total, count: count, ranges: [
      { start: a, end: b }, { start: c, end: d }, { start: e, end: f }
    ], phase: "validate", cursor: 0, outputs: [] }
  }

  def accepted: bool = s.count > 0 and s.count <= 3 and
    s.ranges.indices().forall(i => i >= s.count or valid(s.ranges.nth(i), s.total))
  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (accepted) "split" else "error"),
  }
  action split = all {
    s.phase == "split",
    val r = s.ranges.nth(s.cursor)
    val pages = List(1, 2, 3).select(p => r.start <= p and p <= r.end)
    s' = s.with("outputs", s.outputs.append({ range: r, pages: pages,
      name: chooseName(s.outputs, r) })).with("cursor", s.cursor + 1)
      .with("phase", if (s.cursor + 1 == s.count) "done" else "split"),
  }
  action step = any {
    validate, split,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  val validation = s.phase == "validate" or ((s.phase == "error") == not(accepted))
  val outputCount = s.outputs.length() == s.cursor and s.cursor <= s.count and
    (s.phase != "done" or s.cursor == s.count)
  val orderedRanges = s.outputs.indices().forall(i => s.outputs.nth(i).range == s.ranges.nth(i))
  val pagesCorrect = s.outputs.indices().forall(i =>
    s.outputs.nth(i).pages == List(1, 2, 3).select(p =>
      s.ranges.nth(i).start <= p and p <= s.ranges.nth(i).end))
  val uniqueNames = s.outputs.indices().forall(i => s.outputs.indices().forall(j =>
    i == j or s.outputs.nth(i).name != s.outputs.nth(j).name))
  // False: split ranges remain separate; overlapping pages may recur in outputs.
  val negativeDisjoint = s.outputs.indices().forall(i => s.outputs.indices().forall(j =>
    i == j or s.outputs.nth(i).pages.indices().forall(k =>
      s.outputs.nth(j).pages.indices().forall(l =>
        s.outputs.nth(j).pages.nth(l) != s.outputs.nth(i).pages.nth(k)))))
}
