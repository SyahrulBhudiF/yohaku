// Bounded model of src/features/video-to-gif/process.ts's worker lifecycle.
// Two monotonically allocated IDs (1, 2), at most two worker generations,
// and eight transitions. Messages may be duplicated, late, or unknown; failure
// may come from an old instance. No fairness or eventual completion is assumed.
// A constructor or postMessage can throw, rejecting without inserting pending;
// a throwing post is assumed not delivered. A constructed worker remains current
// after a post throw. Current worker failures terminate it and clear pending.
// Progress callbacks are assumed not to throw or reenter. The model abstracts
// payloads, error codes, JS scheduling, validation, cancellation, and ID overflow.
// Old instances may send arbitrary IDs as an overapproximation; all their events
// are ignored, including when no worker is current. Termination is modeled as a
// recorded invocation, not a guarantee about browser event delivery.
module video_gif_worker {
  type Request = { pending: bool, outcome: str, settlements: int, progress: int }
  type State = { next: int, worker: int, generations: int, a: Request, b: Request,
    isolationBroken: bool, staleFailure: bool, staleMessage: bool, terminated: Set[int] }
  var s: State

  pure val empty = { pending: false, outcome: "none", settlements: 0, progress: 0 }

  pure def settle(r: Request, outcome: str): Request =
    if (r.outcome == "none") r.with("outcome", outcome).with("settlements", r.settlements + 1)
    else r

  pure def failRequest(r: Request): Request =
    if (r.pending) settle(r, "worker").with("pending", false) else r

  pure def deliver(r: Request, kind: str): Request =
    if (not(r.pending)) r
    else if (kind == "progress") r.with("progress", r.progress + 1)
    else settle(r, kind).with("pending", false)

  action init = s' = { next: 1, worker: 0, generations: 0, a: empty, b: empty,
    isolationBroken: false, staleFailure: false, staleMessage: false, terminated: Set() }

  // The entire Promise executor is atomic relative to worker event handlers.
  // On a constructor failure no worker is installed; on a postMessage failure
  // the existing/new worker remains installed. Neither inserts pending.
  action start = {
    nondet mode = Set("ok", "constructorThrow", "postThrow").oneOf()
    all {
      s.next <= 2,
      not(mode == "constructorThrow" and s.worker != 0),
      not(s.worker == 0 and s.generations == 2 and mode != "constructorThrow"),
      val r = if (mode == "ok") empty.with("pending", true)
        else settle(empty, "syncError")
      s' = s.with("next", s.next + 1)
        .with("a", if (s.next == 1) r else s.a)
        .with("b", if (s.next == 2) r else s.b)
        .with("worker", if (s.worker == 0 and mode != "constructorThrow") s.generations + 1 else s.worker)
        .with("generations", if (s.worker == 0 and mode != "constructorThrow") s.generations + 1 else s.generations),
    }
  }

  // Even arbitrary IDs from old instances are ignored before the lookup.
  action message = {
    nondet id = Set(1, 2, 3).oneOf()
    nondet kind = Set("progress", "result", "error").oneOf()
    nondet sender = Set(1, 2).oneOf()
    all {
      sender <= s.generations,
      val a = if (sender == s.worker and id == 1) deliver(s.a, kind) else s.a
      val b = if (sender == s.worker and id == 2) deliver(s.b, kind) else s.b
      s' = s.with("a", a).with("b", b)
        .with("isolationBroken", s.isolationBroken or
          (id != 1 and a != s.a) or (id != 2 and b != s.b))
        .with("staleMessage", s.staleMessage or
          (sender != s.worker and (a != s.a or b != s.b))),
    }
  }

  // Both failure handlers ignore stale instances; current failure terminates.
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

  action step = any { start, message, workerFailure, s' = s }

  val atMostOnce = s.a.settlements <= 1 and s.b.settlements <= 1
  val requestIsolation = not(s.isolationBroken)
  val unallocatedUntouched = (s.next > 1 or s.a == empty) and (s.next > 2 or s.b == empty)
  val noSettledPending = not((s.a.pending and s.a.outcome != "none") or
    (s.b.pending and s.b.outcome != "none"))
  val noStaleFailure = not(s.staleFailure)
  val noStaleMessage = not(s.staleMessage)
  val currentNotTerminated = not(s.terminated.contains(s.worker))
  // False: a current worker can fail and be terminated.
  val negativeNeverTerminates = s.terminated == Set()
}
