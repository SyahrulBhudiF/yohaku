// Bounded abstraction of src/features/word-to-pdf/process.ts and worker.ts.
// Two invocations/IDs and two constructed worker instances; eight steps.
// Reads may overlap and fail before ID allocation. The Promise executor (map
// creation, post and map insertion) is atomic relative to worker events.
// A synchronous constructor or postMessage throw rejects without inserting;
// a throwing post is assumed not delivered. A constructed worker remains
// current after a post throw. Arbitrary messages and failures may arrive from
// any created instance, but stale events are ignored. Current failure clears
// pending and invokes terminate; actual late delivery is not established.
// Result without bytes follows the error branch.
// No validation, bytes, error text, worker internals, cancellation, number
// overflow, browser scheduling guarantees or liveness are proved. This checks
// the model, not the TypeScript or browser. Markdown-to-PDF invokes this path.
//
// Termination records the invocation, not a browser scheduling guarantee.
module word_pdf_worker {
  type Request = { pending: bool, outcome: str, settlements: int, owner: int }
  type State = { started: int, reading: int, readFailed: int, next: int,
    worker: int, generations: int, a: Request, b: Request,
    terminalLeftPending: bool, staleFailure: bool, staleMessage: bool, terminated: Set[int] }
  var s: State

  pure val empty = { pending: false, outcome: "none", settlements: 0, owner: 0 }

  pure def settle(r: Request, outcome: str): Request =
    if (r.outcome == "none") r.with("outcome", outcome).with("settlements", r.settlements + 1)
    else r

  pure def failRequest(r: Request): Request =
    if (r.pending) settle(r, "workerError").with("pending", false) else r

  action init = s' = { started: 0, reading: 0, readFailed: 0, next: 1,
    worker: 0, generations: 0, a: empty, b: empty,
    terminalLeftPending: false, staleFailure: false, staleMessage: false, terminated: Set() }

  action beginRead = all {
    s.started < 2,
    s' = s.with("started", s.started + 1).with("reading", s.reading + 1),
  }

  action readFailure = all {
    s.reading > 0,
    s' = s.with("reading", s.reading - 1).with("readFailed", s.readFailed + 1),
  }

  action post = {
    nondet mode = Set("ok", "constructorThrow", "postThrow").oneOf()
    all {
      s.reading > 0,
      not(mode == "constructorThrow" and s.worker != 0),
      not(s.worker == 0 and s.generations == 2 and mode != "constructorThrow"),
      val instance = if (s.worker == 0 and mode != "constructorThrow") s.generations + 1 else s.worker
      val r = if (mode == "ok") empty.with("pending", true).with("owner", instance) else empty
      val started = if (mode == "ok") r else settle(r, "syncError")
      s' = s.with("reading", s.reading - 1).with("next", s.next + 1)
        .with("a", if (s.next == 1) started else s.a)
        .with("b", if (s.next == 2) started else s.b)
        .with("worker", instance)
        .with("generations", if (s.worker == 0 and mode != "constructorThrow") instance else s.generations),
    }
  }

  action message = {
    nondet id = Set(1, 2).oneOf()
    nondet kind = Set("result", "error").oneOf()
    nondet sender = Set(1, 2).oneOf()
    val target = if (id == 1) s.a else s.b
    val updated = if (sender == s.worker and target.pending) settle(target, kind).with("pending", false) else target
    all {
      sender <= s.generations,
      s' = s.with("a", if (id == 1) updated else s.a)
        .with("b", if (id == 2) updated else s.b)
        .with("staleMessage", s.staleMessage or (sender != s.worker and target != updated))
        .with("terminalLeftPending", s.terminalLeftPending or
          (sender == s.worker and target.pending and updated.pending)),
    }
  }

  action workerFailure = {
    nondet sender = Set(1, 2).oneOf()
    all {
      sender <= s.generations,
      val current = sender == s.worker
      val a = if (current) failRequest(s.a) else s.a
      val b = if (current) failRequest(s.b) else s.b
      val worker = if (current) 0 else s.worker
      s' = s.with("a", a).with("b", b).with("worker", worker)
        .with("terminated", if (current) s.terminated.union(Set(sender)) else s.terminated)
        .with("staleFailure", s.staleFailure or
          (not(current) and (a != s.a or b != s.b or worker != s.worker))),
    }
  }

  action step = any { beginRead, readFailure, post, message, workerFailure, s' = s }

  val atMostOnce = s.a.settlements <= 1 and s.b.settlements <= 1
  val allocationConsistent = (s.next > 1 or s.a == empty) and (s.next > 2 or s.b == empty)
  val pendingHasAllocatedId = (not(s.a.pending) or s.next > 1) and (not(s.b.pending) or s.next > 2)
  val readAccounting = s.started == s.reading + s.readFailed + s.next - 1
  val terminalRemovesPending = not(s.terminalLeftPending)

  val noSettledPending = not((s.a.pending and s.a.outcome != "none") or
    (s.b.pending and s.b.outcome != "none"))
  val noStaleFailure = not(s.staleFailure)
  val noStaleMessage = not(s.staleMessage)
  val currentNotTerminated = not(s.terminated.contains(s.worker))
  // False: a current worker can fail and be terminated.
  val negativeNeverTerminates = s.terminated == Set()
}
