// Bounded arithmetic model of buildIco in src/libs/utils/favicon.ts.
// Inputs: 0..3 images, with each PNG byte length independently in 0..3.
// Zero lengths and zero images are accepted by buildIco even if not useful ICOs.
// The length slots beyond count are ignored. Each step writes one entry in order;
// after all entries are written the model stutters. Four steps cover completion.
// Header = 6 bytes + 16 bytes per directory entry, total = header + payloads.
// Intervals are half-open; empty payloads occupy no bytes and may share offsets.
// Assumes exact nonnegative integer arithmetic, successful allocation/copy and
// lengths/offsets fitting the 32-bit ICO fields. Bounds make overflow impossible.
// No actual bytes, PNG validity, image dimensions, DataView serialization,
// JavaScript allocation limits, or behavior outside these bounds are modeled.
// This checks the abstraction, not the TypeScript implementation.
//
// Run from the repository root (Apalache; Java 21):
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/favicon-ico.qnt --main favicon_ico --server-endpoint localhost:8837 --invariants entriesFit entriesDisjoint exactEntries completed --max-steps 4
// Negative control: replace the correct offset advance with advance-minus-one.
// The following must fail with a counterexample, not a tool error:
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/favicon-ico.qnt --main favicon_ico --server-endpoint localhost:8837 --step brokenStep --invariants entriesDisjoint --max-steps 4
module favicon_ico {
  type Entry = { offset: int, length: int }
  var count: int
  var lengths: List[int]
  var cursor: int
  var offset: int
  var entries: List[Entry]

  val header = 6 + count * 16
  val total = header + lengths.indices().fold(0, (sum, i) =>
    if (i < count) sum + lengths.nth(i) else sum)

  action init = {
    nondet n = Set(0, 1, 2, 3).oneOf()
    nondet a = Set(0, 1, 2, 3).oneOf()
    nondet b = Set(0, 1, 2, 3).oneOf()
    nondet c = Set(0, 1, 2, 3).oneOf()
    all {
      count' = n, lengths' = List(a, b, c), cursor' = 0,
      offset' = 6 + n * 16, entries' = List(),
    }
  }

  action advance(broken) = if (cursor < count) all {
    count' = count, lengths' = lengths, cursor' = cursor + 1,
    entries' = entries.append({ offset: offset, length: lengths.nth(cursor) }),
    offset' = offset + lengths.nth(cursor) - (if (broken) 1 else 0),
  } else all {
    count' = count, lengths' = lengths, cursor' = cursor,
    offset' = offset, entries' = entries,
  }

  action step = advance(false)
  action brokenStep = advance(true)

  val entriesFit = entries.indices().forall(i => {
    val e = entries.nth(i)
    e.length >= 0 and e.offset >= header and e.offset + e.length <= total
  })
  val entriesDisjoint = entries.indices().forall(i => entries.indices().forall(j => {
    val a = entries.nth(i)
    val b = entries.nth(j)
    i == j or a.length == 0 or b.length == 0 or
      a.offset + a.length <= b.offset or b.offset + b.length <= a.offset
  }))
  // Check the directory exactly matches the independent prefix-sum specification.
  val exactEntries = entries.length() == cursor and entries.indices().forall(i =>
    entries.nth(i).length == lengths.nth(i) and
    entries.nth(i).offset == header + lengths.indices().fold(0, (sum, j) =>
      if (j < i) sum + lengths.nth(j) else sum))
  val completed = cursor >= 0 and cursor <= count and
    (cursor == count implies offset == total)
}
