// Bounded abstraction of src/features/video-to-mp3/process.ts.
//
// Two IDs and two successfully constructed instances; eight transitions.
// The Promise executor runs atomically relative to events. Construction and
// postMessage can throw synchronously before insertion; a failed post is assumed
// not to deliver a message. The constructed worker remains current on post throw.
// Messages may use arbitrary IDs, including late/duplicate events; stale events
// are ignored. Current failure clears pending and invokes terminate. Actual
// browser event delivery after errors or termination is not established here.
// Progress callbacks are assumed neither to throw nor reenter. Payloads,
// validation, resource cleanup, JS number overflow, scheduling details and
// liveness are abstracted. This verifies this model, not TypeScript or browsers.
// Termination records the invocation, not a browser scheduling guarantee.
module video_mp3_worker {
  type Request = { pending: bool, outcome: str, settlements: int, owner: int, progress: int }
  type State = { next: int, worker: int, generations: int, a: Request, b: Request,
    wrongSource: bool, terminalLeftPending: bool, staleFailure: bool,
    staleMessage: bool, terminated: Set[int] }
  var s: State

  pure val empty = { pending: false, outcome: "none", settlements: 0, owner: 0, progress: 0 }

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
    wrongSource: false, terminalLeftPending: false, staleFailure: false,
    staleMessage: false, terminated: Set() }

  action start = {
    nondet mode = Set("ok", "constructorThrow", "postThrow").oneOf()
    all {
      s.next <= 2,
      not(mode == "constructorThrow" and s.worker != 0),
      not(s.worker == 0 and s.generations == 2 and mode != "constructorThrow"),
      val instance = if (s.worker == 0 and mode != "constructorThrow") s.generations + 1 else s.worker
      val r = if (mode == "ok") empty.with("pending", true).with("owner", instance) else empty
      val started = if (mode == "ok") r else settle(r, "syncError")
      s' = s.with("next", s.next + 1)
        .with("a", if (s.next == 1) started else s.a)
        .with("b", if (s.next == 2) started else s.b)
        .with("worker", instance)
        .with("generations", if (s.worker == 0 and mode != "constructorThrow") instance else s.generations),
    }
  }

  action message = {
    nondet id = Set(1, 2).oneOf()
    nondet kind = Set("progress", "result", "error").oneOf()
    nondet sender = Set(1, 2).oneOf()
    val target = if (id == 1) s.a else s.b
    val updated = if (sender == s.worker) deliver(target, kind) else target
    all {
      sender <= s.generations,
      s' = s.with("a", if (id == 1) updated else s.a)
        .with("b", if (id == 2) updated else s.b)
        .with("wrongSource", s.wrongSource or (target != updated and target.owner != sender))
        .with("staleMessage", s.staleMessage or (sender != s.worker and target != updated))
        .with("terminalLeftPending", s.terminalLeftPending or
          (sender == s.worker and target.pending and kind != "progress" and updated.pending)),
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
  val allocationConsistent = (s.next > 1 or s.a == empty) and (s.next > 2 or s.b == empty)
  val pendingHasAllocatedId = (not(s.a.pending) or s.next > 1) and (not(s.b.pending) or s.next > 2)
  val sourceMatchesPosted = not(s.wrongSource)
  val terminalRemovesPending = not(s.terminalLeftPending)

  val noSettledPending = not((s.a.pending and s.a.outcome != "none") or
    (s.b.pending and s.b.outcome != "none"))
  val noStaleFailure = not(s.staleFailure)
  val noStaleMessage = not(s.staleMessage)
  val currentNotTerminated = not(s.terminated.contains(s.worker))
  // False: a current worker can fail and be terminated.
  val negativeNeverTerminates = s.terminated == Set()
}
