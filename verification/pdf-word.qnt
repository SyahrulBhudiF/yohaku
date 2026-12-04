// Bounded specification of createWordDocument's paragraph mapping, not an
// execution or proof of TypeScript, docx, DOCX serialization, or rendering.
// Inputs: 0..3 pages, each independently selected from the six row lists below.
// Strings are opaque representative row.text values; an empty string row is
// distinct from a page with no rows. Row geometry and other fields are ignored.
// Every empty page produces one empty paragraph; each nonempty page produces
// one paragraph per row. Only the first paragraph of each page after page zero
// has pageBreakBefore. Paragraph spacing/TextRun construction are not modeled.
// Page breaks are attributes, not a guarantee about rendered Word pagination.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/pdf-word.qnt --main pdf_word --server-endpoint localhost:8894 --invariants cursorBounded paragraphCount mapping --max-steps 4
// Negative control (expected failure: a later empty page has a break):
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/pdf-word.qnt --main pdf_word --server-endpoint localhost:8894 --invariant negativeEmptyNeverBreaks --max-steps 4
module pdf_word {
  type Paragraph = { text: str, pageBreakBefore: bool }
  pure val pages = Set(List(), List("a"), List("b"), List("a", "b"), List("b", "a"), List("", "a"))
  var s: { input: List[List[str]], cursor: int, output: List[Paragraph] }

  action init = {
    nondet count = Set(0, 1, 2, 3).oneOf()
    nondet a = pages.oneOf()
    nondet b = pages.oneOf()
    nondet c = pages.oneOf()
    s' = { input: List(a, b, c).slice(0, count), cursor: 0, output: [] }
  }

  action step = if (s.cursor < s.input.length()) {
    val rows = s.input.nth(s.cursor)
    val paragraphs = if (rows.length() == 0)
      List({ text: "", pageBreakBefore: s.cursor > 0 })
    else rows.foldl(List(), (acc, text) =>
      acc.append({ text: text, pageBreakBefore: s.cursor > 0 and acc.length() == 0 }))
    s' = s.with("cursor", s.cursor + 1).with("output", s.output.concat(paragraphs))
  } else s' = s

  pure def paragraphSize(rows: List[str]): int = if (rows.length() == 0) 1 else rows.length()
  pure def offset(input: List[List[str]], page: int): int =
    input.slice(0, page).foldl(0, (total, rows) => total + paragraphSize(rows))

  val cursorBounded = s.cursor >= 0 and s.cursor <= s.input.length()
  val paragraphCount = s.output.length() == offset(s.input, s.cursor)
  // Check each output position against its source page and row independently
  // of the transition's list construction, including empty-page placeholders.
  val mapping = s.input.slice(0, s.cursor).indices().forall(p => {
    val rows = s.input.nth(p)
    val start = offset(s.input, p)
    s.output.slice(start, start + paragraphSize(rows)).indices().forall(i => all {
      s.output.nth(start + i).text == (if (rows.length() == 0) "" else rows.nth(i)),
      s.output.nth(start + i).pageBreakBefore == (p > 0 and i == 0),
    })
  })
  val negativeEmptyNeverBreaks = s.input.slice(0, s.cursor).indices().forall(p =>
    s.input.nth(p).length() != 0 or not(s.output.nth(offset(s.input, p)).pageBreakBefore))
}
