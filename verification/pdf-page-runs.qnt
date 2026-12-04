// Bounded model of groupConsecutivePages in src/libs/utils/pdf/pages.ts.
// Inputs have length 0..4, two abstract file IDs and page numbers 1..2;
// repetitions, descending numbers, and returning to a previous file are allowed.
// File equality is exact. Page values are opaque: numerical adjacency is not
// relevant. This models the loop, not JavaScript or qpdf/PDF operations.
module pdf_page_runs {
  type Page = { fileId: int, pageNumber: int }
  type Run = { fileId: int, pages: List[int] }
  var s: { input: List[Page], cursor: int, runs: List[Run] }

  action init = {
    nondet count = Set(0, 1, 2, 3, 4).oneOf()
    nondet f1 = Set(0, 1).oneOf()
    nondet f2 = Set(0, 1).oneOf()
    nondet f3 = Set(0, 1).oneOf()
    nondet f4 = Set(0, 1).oneOf()
    nondet p1 = Set(1, 2).oneOf()
    nondet p2 = Set(1, 2).oneOf()
    nondet p3 = Set(1, 2).oneOf()
    nondet p4 = Set(1, 2).oneOf()
    val candidates = List({ fileId: f1, pageNumber: p1 },
      { fileId: f2, pageNumber: p2 }, { fileId: f3, pageNumber: p3 },
      { fileId: f4, pageNumber: p4 })
    s' = { input: candidates.slice(0, count), cursor: 0, runs: [] }
  }

  action step = if (s.cursor < s.input.length()) {
    val page = s.input.nth(s.cursor)
    val n = s.runs.length()
    val updated = if (n == 0) List({ fileId: page.fileId, pages: [page.pageNumber] })
      else if (s.runs.nth(n - 1).fileId == page.fileId)
        s.runs.replaceAt(n - 1, s.runs.nth(n - 1).with("pages",
          s.runs.nth(n - 1).pages.append(page.pageNumber)))
      else s.runs.append({ fileId: page.fileId, pages: [page.pageNumber] })
    s' = s.with("runs", updated).with("cursor", s.cursor + 1)
  } else s' = s

  // Flatten independently to compare both file IDs and page numbers with the
  // exact processed prefix, including duplicate pages and empty input.
  def flattened: List[Page] = s.runs.foldl(List(), (acc, block) =>
    block.pages.foldl(acc, (pages, number) =>
      pages.append({ fileId: block.fileId, pageNumber: number })))
  val ordering = flattened == s.input.slice(0, s.cursor)
  // Together with ordering, nonempty runs and unequal adjacent IDs ensure that
  // every run is exactly a maximal contiguous block in the processed prefix.
  val maximality = s.runs.indices().forall(i =>
    s.runs.nth(i).pages.length() > 0 and
    (i == 0 or s.runs.nth(i - 1).fileId != s.runs.nth(i).fileId))
  val cursorBounded = s.cursor >= 0 and s.cursor <= s.input.length()

  // Deliberately false: the same file can appear in separate runs (A,B,A).
  val negativeUniqueFiles = s.runs.indices().forall(i =>
    s.runs.indices().forall(j => i == j or
      s.runs.nth(i).fileId != s.runs.nth(j).fileId))
}
