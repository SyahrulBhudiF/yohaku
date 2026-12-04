// Models input positions (not caller-provided IDs) for one three-image batch.
// Assumes finishing jobs can succeed or return a typed failure. No cancellation,
// codec defects, elapsed-time guarantees or archive output are modeled.
module image_batch {
  pure val inputs = Set(0, 1, 2)
  pure val limit = 2

  var queued: Set[int]
  var running: Set[int]
  var succeeded: Set[int]
  var failed: Set[int]

  action init = all {
    queued' = inputs,
    running' = Set(),
    succeeded' = Set(),
    failed' = Set(),
  }

  action start = {
    nondet job = queued.oneOf()
    all {
      running.size() < limit,
      queued' = queued.exclude(Set(job)),
      running' = running.union(Set(job)),
      succeeded' = succeeded,
      failed' = failed,
    }
  }

  action finishAs(job: int, reported: int, success: bool): bool = all {
    queued' = queued,
    running' = running.exclude(Set(job)),
    succeeded' = if (success) succeeded.union(Set(reported)) else succeeded,
    failed' = if (success) failed else failed.union(Set(reported)),
  }

  action finish = {
    nondet job = running.oneOf()
    nondet success = Set(true, false).oneOf()
    finishAs(job, job, success)
  }

  action done = all {
    queued == Set() and running == Set(),
    queued' = queued, running' = running, succeeded' = succeeded, failed' = failed,
  }

  action step = any { start, finish, done }

  // Negative control: completing one job while recording another one's outcome.
  action brokenStep = any {
    start,
    finish,
    done,
    all { running.contains(0), queued.contains(1), finishAs(0, 1, true) },
  }

  val allItemsAccountedFor =
    queued.union(running).union(succeeded).union(failed) == inputs and
    queued.size() + running.size() + succeeded.size() + failed.size() == inputs.size()
  val concurrencyBounded = running.size() <= limit
}
