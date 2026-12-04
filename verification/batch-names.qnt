// Bounded abstraction of uniqueName in src/features/image-tools/batch-process.ts.
// Inputs are 0..3 independently chosen, already-sanitized successful output
// names, in processing order: 10 = "a.png", 12 = "a-2.png", 200 = ".env",
// 300 = "a". Repetition is allowed. Name integers encode distinct exact,
// case-sensitive strings: 10+n = "a-n.png", 120+n = "a-2-n.png",
// 200+n = ".env-n", 300+n = "a-n", for n in 2..3. In particular,
// 12 is both an input and the suffix-2 candidate for "a.png".
// These tables instantiate lastIndexOf('.') and dot > 0: the final extension
// is retained for the first two inputs; a leading dot alone is not an
// extension, and a name without a dot has none. They do not implement general
// string parsing. With at most two previous outputs, if the original is used,
// one of suffixes 2 and 3 is free. No finite bound is claimed for real batches.
// The model excludes sanitization, filenames outside this table, JS strings,
// TypeScript execution, image processing, failures, ZIP writing and ZIP reader
// behavior. It checks the abstract allocation, not the implementation itself.
//
// Positive:
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" JAVA_TOOL_OPTIONS=-Xmx512m pnpm exec quint verify verification/batch-names.qnt --main batch_names --server-endpoint localhost:19932 --invariants uniqueOutputs preservation allocation --max-steps 3
// Negative control: always use suffix 2 after an original collision; expected
// counterexample when suffix 2 is already taken.
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" JAVA_TOOL_OPTIONS=-Xmx512m pnpm exec quint verify verification/batch-names.qnt --main batch_names --server-endpoint localhost:19932 --step brokenStep --invariant uniqueOutputs --max-steps 3
module batch_names {
  type Output = { source: int, name: int }
  var s: { input: List[int], cursor: int, output: List[Output] }

  pure def candidate(name: int, suffix: int): int =
    if (suffix == 1) name
    else if (name == 10) 10 + suffix
    else if (name == 12) 120 + suffix
    else name + suffix

  pure def taken(output: List[Output], name: int): bool =
    output.indices().exists(i => output.nth(i).name == name)

  pure def choose(output: List[Output], name: int): int =
    if (not(taken(output, name))) name
    else if (not(taken(output, candidate(name, 2)))) candidate(name, 2)
    else candidate(name, 3)

  action init = {
    nondet count = Set(0, 1, 2, 3).oneOf()
    nondet a = Set(10, 12, 200, 300).oneOf()
    nondet b = Set(10, 12, 200, 300).oneOf()
    nondet c = Set(10, 12, 200, 300).oneOf()
    s' = { input: List(a, b, c).slice(0, count), cursor: 0, output: [] }
  }

  action step = if (s.cursor < s.input.length()) {
    val name = s.input.nth(s.cursor)
    s' = s.with("cursor", s.cursor + 1).with("output",
      s.output.append({ source: name, name: choose(s.output, name) }))
  } else s' = s

  action brokenStep = if (s.cursor < s.input.length()) {
    val name = s.input.nth(s.cursor)
    val chosen = if (taken(s.output, name)) candidate(name, 2) else name
    s' = s.with("cursor", s.cursor + 1).with("output",
      s.output.append({ source: name, name: chosen }))
  } else s' = s

  val uniqueOutputs = s.output.indices().forall(i => s.output.indices().forall(j =>
    i == j or s.output.nth(i).name != s.output.nth(j).name))
  val preservation = s.cursor >= 0 and s.cursor <= s.input.length() and
    s.output.length() == s.cursor and s.output.indices().forall(i =>
      s.output.nth(i).source == s.input.nth(i))
  // Independent relational specification: the selected candidate is the first
  // available in the ordered list; every preceding candidate appeared earlier.
  val allocation = s.output.indices().forall(i =>
    Set(1, 2, 3).exists(n =>
      s.output.nth(i).name == candidate(s.input.nth(i), n) and
      Set(1, 2, 3).forall(k => k >= n or
        s.output.indices().exists(j => j < i and
          s.output.nth(j).name == candidate(s.input.nth(i), k)))))
}
