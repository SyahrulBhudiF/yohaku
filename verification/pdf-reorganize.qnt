// Bounded UI-level abstraction of store.ts and process.ts, not TypeScript verification.
// One file has exactly three initially distinct pages. Reorder swaps two pages;
// repeated swaps generate all permutations. Only existing page IDs are edited.
// setPages is assumed to receive a permutation, not arbitrary caller-supplied data.
// Save is atomic: concurrent requests, failures, URLs and PDF bytes are omitted.
module pdf_reorganize {
  type Page = { id: int, rotation: int }
  var s: { loaded: bool, pages: List[Page], result: bool, output: List[Page] }

  action init = s' = { loaded: false, pages: [], result: false, output: [] }

  action load = s' = { loaded: true, pages: [
    { id: 1, rotation: 0 }, { id: 2, rotation: 0 }, { id: 3, rotation: 0 }
  ], result: false, output: [] }

  action reset = s' = { loaded: false, pages: [], result: false, output: [] }

  action reorder = {
    nondet i = s.pages.indices().oneOf()
    nondet j = s.pages.indices().oneOf()
    all {
      i != j,
      s' = s.with("pages", s.pages.replaceAt(i, s.pages.nth(j))
        .replaceAt(j, s.pages.nth(i))).with("result", false).with("output", []),
    }
  }

  action remove = {
    nondet i = s.pages.indices().oneOf()
    all {
      s.pages.length() > 1,
      s' = s.with("pages", s.pages.select(p => p.id != s.pages.nth(i).id))
        .with("result", false).with("output", []),
    }
  }

  action rotate = {
    nondet i = s.pages.indices().oneOf()
    val p = s.pages.nth(i)
    s' = s.with("pages", s.pages.replaceAt(i,
      { id: p.id, rotation: (p.rotation + 90) % 360 }))
      .with("result", false).with("output", [])
  }

  // process.ts maps each current page to pageNumber and rotation in order.
  action save = all {
    s.loaded, s.pages.length() > 0,
    s' = s.with("result", true).with("output", s.pages),
  }

  action step = any { load, reset, reorder, remove, rotate, save }

  val filePageConsistency = if (s.loaded) s.pages.length() >= 1 and s.pages.length() <= 3
    else s.pages.length() == 0
  val validPages = s.pages.indices().forall(i =>
    Set(1, 2, 3).contains(s.pages.nth(i).id) and
    Set(0, 90, 180, 270).contains(s.pages.nth(i).rotation))
  val uniquePages = s.pages.indices().forall(i => s.pages.indices().forall(j =>
    i == j or s.pages.nth(i).id != s.pages.nth(j).id))
  val resultMatchesPages = if (s.result) s.loaded and s.output == s.pages and s.output.length() > 0
    else s.output.length() == 0

  // Deliberately false: one permitted rotation should produce a counterexample.
  val negativeNeverRotated = s.pages.indices().forall(i => s.pages.nth(i).rotation == 0)
}
