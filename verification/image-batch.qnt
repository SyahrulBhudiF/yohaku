// Abstracts image batch scheduling and per-item outcomes, not codec behavior.
module image_batch {
  pure val total = 3
  pure val limit = 2

  var queued: int
  var running: int
  var succeeded: int
  var failed: int

  action init = all {
    queued' = total,
    running' = 0,
    succeeded' = 0,
    failed' = 0,
  }

  action start = all {
    queued > 0,
    running < limit,
    queued' = queued - 1,
    running' = running + 1,
    succeeded' = succeeded,
    failed' = failed,
  }

  action finish = {
    nondet success = Set(true, false).oneOf()
    all {
      running > 0,
      queued' = queued,
      running' = running - 1,
      succeeded' = if (success) succeeded + 1 else succeeded,
      failed' = if (success) failed else failed + 1,
    }
  }

  action step = any {
    start,
    finish,
    all {
      queued == 0 and running == 0,
      queued' = queued,
      running' = running,
      succeeded' = succeeded,
      failed' = failed,
    },
  }

  val allItemsAccountedFor =
    queued >= 0 and running >= 0 and succeeded >= 0 and failed >= 0 and
    queued + running + succeeded + failed == total
  val concurrencyBounded = running <= limit
}
