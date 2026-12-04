// Bounded JSON-to-CSV table model, after validation and Object.keys enumeration.
// Exactly two objects, each with any duplicate-free sequence over a,b,c (all
// 16 permutations of subsets), and independently chosen formatted string values
// "" or "x" for each key of each object. Both objects may be empty; together
// they must contain a key, matching the successful conversion path. Values for
// absent keys are immaterial. Output rows are cells before CSV escaping.
//
// Keys are non-index string keys: Object.keys returns own enumerable string
// keys in insertion order. For general JS objects integer-index keys precede
// other strings in ascending numeric order, and symbols are omitted; this model
// instead takes the already-enumerated key sequences as input. No prototype,
// parsing, formatting of non-string values, serialization, or TS execution is
// modeled or verified.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH JAVA_TOOL_OPTIONS=-Xmx512m pnpm exec quint verify verification/json-to-csv.qnt --main json_to_csv --server-endpoint localhost:19931 --invariants columnContract alignmentContract --max-steps 2
// Negative control, expected counterexample:
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH JAVA_TOOL_OPTIONS=-Xmx512m pnpm exec quint verify verification/json-to-csv.qnt --main json_to_csv --server-endpoint localhost:19931 --invariant negativeNoMissingFields --max-steps 2
module json_to_csv {
  pure val sequences = Set(
    List(), List("a"), List("b"), List("c"),
    List("a", "b"), List("a", "c"), List("b", "a"),
    List("b", "c"), List("c", "a"), List("c", "b"),
    List("a", "b", "c"), List("a", "c", "b"),
    List("b", "a", "c"), List("b", "c", "a"),
    List("c", "a", "b"), List("c", "b", "a")
  )
  type Object = { keys: List[str], a: str, b: str, c: str }
  pure def has(items: List[str], key: str): bool =
    items.indices().exists(i => items.nth(i) == key)
  pure def value(obj: Object, key: str): str =
    if (key == "a") obj.a else if (key == "b") obj.b else obj.c

  var first: Object
  var second: Object
  var phase: str
  var columns: List[str]
  var rows: List[List[str]]

  action init = {
    nondet k1 = sequences.oneOf()
    nondet k2 = sequences.oneOf()
    nondet a1 = Set("", "x").oneOf()
    nondet b1 = Set("", "x").oneOf()
    nondet c1 = Set("", "x").oneOf()
    nondet a2 = Set("", "x").oneOf()
    nondet b2 = Set("", "x").oneOf()
    nondet c2 = Set("", "x").oneOf()
    all {
      k1.length() + k2.length() > 0,
      first' = { keys: k1, a: a1, b: b1, c: c1 },
      second' = { keys: k2, a: a2, b: b2, c: c2 },
      phase' = "ready", columns' = List(), rows' = List(),
    }
  }

  action convert = {
    val items = first.keys.concat(second.keys)
    val cols = items.foldl(List(), (acc, key) =>
      if (has(acc, key)) acc else acc.append(key))
    all {
      phase == "ready", phase' = "done", first' = first, second' = second,
      columns' = cols,
      rows' = List(first, second).foldl(List(), (output, obj) =>
        output.append(cols.foldl(List(), (cells, key) =>
          cells.append(if (has(obj.keys, key)) value(obj, key) else "")))),
    }
  }
  action step = any {
    convert,
    all { phase == "done", phase' = phase, first' = first, second' = second,
      columns' = columns, rows' = rows },
  }

  // Independent characterization: exactly the occurring keys, no duplicates,
  // and each pair ordered by its first occurrence in the concatenated input.
  val columnContract = phase != "done" or {
    val items = first.keys.concat(second.keys)
    all {
      Set("a", "b", "c").forall(k => has(columns, k) == has(items, k)),
      columns.indices().forall(i => columns.indices().forall(j =>
        i == j or columns.nth(i) != columns.nth(j))),
      columns.indices().forall(i => columns.indices().forall(j =>
        i >= j or items.indices().exists(p => items.indices().exists(q =>
          p < q and items.nth(p) == columns.nth(i) and items.nth(q) == columns.nth(j) and
          items.indices().forall(r => r >= p or items.nth(r) != columns.nth(i)) and
          items.indices().forall(r => r >= q or items.nth(r) != columns.nth(j)))))),
    }
  }
  val alignmentContract = phase != "done" or all {
    rows.length() == 2,
    rows.indices().forall(r => {
      val obj = if (r == 0) first else second
      all {
        rows.nth(r).length() == columns.length(),
        columns.indices().forall(i => {
          val key = columns.nth(i)
          if (has(obj.keys, key)) rows.nth(r).nth(i) == value(obj, key)
          else rows.nth(r).nth(i) == ""
        }),
      }
    }),
  }
  // Deliberately false: an output row can lack a column's key.
  val negativeNoMissingFields = phase != "done" or
    columns.indices().forall(i => has(first.keys, columns.nth(i)))
}
