import { Effect } from "effect"

/**
 * Races an effect against an external abort signal. Aborting interrupts the
 * fiber, so queued work stops and in-flight results are discarded.
 */
export const interruptOnAbort =
  (signal?: AbortSignal) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    if (!signal) return effect

    const aborted = Effect.callback<never>((resume) => {
      if (signal.aborted) {
        resume(Effect.interrupt)

        return
      }

      const onAbort = () => resume(Effect.interrupt)

      signal.addEventListener("abort", onAbort, { once: true })

      return Effect.sync(() => signal.removeEventListener("abort", onAbort))
    })

    return Effect.suspend(() =>
      signal.aborted ? Effect.interrupt : Effect.raceFirst(effect, aborted),
    )
  }
