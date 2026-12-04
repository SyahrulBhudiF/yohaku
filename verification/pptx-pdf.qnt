// Bounded slide-order abstraction of packages/pptx-pdf-core/src/parse.rs
// (read_presentation, Parser::run, parse_slide) and render.rs (render).
// Candidates are already-decoded sldId children of the first sldIdLst.
// 0 = missing relationship ID, 1 = missing relationship, 2 = external,
// 3/4 = internal relationship to abstract target A/B. Repeated targets are
// intentional; the parser neither deduplicates nor checks relationship kind.
// At most three entries, rather than the production limit of 300 accepted
// paths. We assume all other parsing and rendering work succeeds. Abstract
// target labels stand in for successfully parsed slide content; the actual
// Slide does not store its path. PDF library page-tree ordering is assumed.
// XML, relationship construction/target resolution, actual slide contents,
// all other failures, and PDF serialization are outside this model.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH \
//   pnpm exec quint verify verification/pptx-pdf.qnt --main pptx_pdf \
//   --invariants ordering rejection --max-steps 8 --server-endpoint localhost:8847
// Run negativeControl separately; it must produce a counterexample.
module pptx_pdf {
  var s: { input: List[int], cursor: int, paths: List[int],
    phase: int, rendered: List[int] }

  action init = {
    nondet count = Set(0, 1, 2, 3).oneOf()
    nondet a = Set(0, 1, 2, 3, 4).oneOf()
    nondet b = Set(0, 1, 2, 3, 4).oneOf()
    nondet c = Set(0, 1, 2, 3, 4).oneOf()
    s' = { input: List(a, b, c).slice(0, count), cursor: 0,
      paths: [], phase: 0, rendered: [] }
  }

  // Phase 0 collects paths in document order. Phase 1 is the successful
  // parse/render loop; phase 2 is NoSlides and phase 3 is completed output.
  action step = if (s.phase == 0 and s.cursor < s.input.length()) {
    val entry = s.input.nth(s.cursor)
    s' = s.with("cursor", s.cursor + 1).with("paths",
      if (entry >= 3) s.paths.append(entry) else s.paths)
  } else if (s.phase == 0) {
    s' = s.with("phase", if (s.paths.length() == 0) 2 else 1).with("cursor", 0)
  } else if (s.phase == 1 and s.cursor < s.paths.length()) {
    s' = s.with("rendered", s.rendered.append(s.paths.nth(s.cursor)))
      .with("cursor", s.cursor + 1)
  } else if (s.phase == 1) {
    s' = s.with("phase", 3)
  } else s' = s

  // Compute the specification independently from the input sequence.
  def selected(n: int): List[int] = s.input.slice(0, n).foldl(List(),
    (acc, x) => if (x >= 3) acc.append(x) else acc)
  val ordering = if (s.phase == 0)
      s.paths == selected(s.cursor) and s.rendered == []
    else s.paths == selected(s.input.length()) and
      s.rendered == s.paths.slice(0, if (s.phase == 2) 0 else s.cursor) and
      (s.phase == 3 implies s.rendered == selected(s.input.length()))
  val rejection = (s.phase == 2 implies s.paths == [] and s.rendered == []) and
    (s.phase == 1 or s.phase == 3 implies s.paths.length() > 0)

  // Deliberately false: repeated internal relationships are not deduplicated.
  val negativeControl = s.rendered.indices().forall(i =>
    s.rendered.indices().forall(j => i == j or s.rendered.nth(i) != s.rendered.nth(j)))
}
