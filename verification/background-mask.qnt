// Finite abstraction of matte.rs's binary flood-fill before inversion/feathering.
// A fixed 3x3 grid has an arbitrary eligible subset: eligibility abstracts
// squared_distance <= high_squared after sampling and threshold selection.
// All eligible border pixels are seeded atomically. Pending pixels are popped
// in arbitrary order rather than the Rust stack's LIFO order; one pop discovers
// all eligible, unmasked orthogonal neighbors atomically. This overapproximates
// the pop order but preserves the mask and pending-work semantics.
// Empty border seeds represent Rust's early empty-result return, not an output
// mask. Sampling, RGB arithmetic, input validation, inversion, feathering,
// alpha, despill, allocation, and the Rust/WASM implementation are not modeled.
module background_mask {
  pure val cells = Set(0, 1, 2, 3, 4, 5, 6, 7, 8)
  pure val border = Set(0, 1, 2, 3, 5, 6, 7, 8)

  pure def adjacent(a: int, b: int): bool =
    (a / 3 == b / 3 and (a == b + 1 or b == a + 1)) or
    (a == b + 3 or b == a + 3)

  type State = { eligible: Set[int], mask: Set[int], pending: Set[int] }
  var s: State

  action init = {
    nondet eligible = cells.powerset().oneOf()
    val seeds = eligible.intersect(border)
    s' = { eligible: eligible, mask: seeds, pending: seeds }
  }

  action step = any {
    {
      nondet p = s.pending.oneOf()
      val discovered = s.eligible.exclude(s.mask).filter(q => adjacent(p, q))
      s' = s.with("mask", s.mask.union(discovered))
        .with("pending", s.pending.exclude(Set(p)).union(discovered))
    },
    all { s.pending == Set(), s' = s },
  }

  // On this grid every cell except 4 is on the border. The center is
  // reachable exactly when it and at least one orthogonal neighbor qualify.
  def reachable: Set[int] = s.eligible.intersect(border).union(
    if (s.eligible.contains(4) and
        s.eligible.intersect(Set(1, 3, 5, 7)) != Set()) Set(4) else Set())

  val maskIsEligibleAndConnected = s.mask.subseteq(reachable)
  val pendingIsMasked = s.pending.subseteq(s.mask)
  val completeWhenDrained = s.pending != Set() or s.mask == reachable
  val seedsAlwaysMasked = s.eligible.intersect(border).subseteq(s.mask)

  // Deliberately false: an eligible interior pixel can be border-connected.
  val negativeNoInterior = not(s.mask.contains(4))
}
