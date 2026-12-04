// Abstracts fetchAllowedTarget in src/apis/social-media-proxy.server.ts.
// URL parsing and actual HTTP behavior are outside this model.
module media_redirect {
  var phase: str
  var redirects: int
  var safeTarget: bool
  var unsafeFetch: bool
  var fetches: int

  // The handler validates the initial URL before entering fetchAllowedTarget.
  action init = all {
    phase' = "ready",
    redirects' = 0,
    safeTarget' = true,
    unsafeFetch' = false,
    fetches' = 0,
  }

  // One step represents a fetch and its response. A redirect target may be
  // rejected by URL validation, or accepted and fetched on the next step.
  action fetchStep = {
    nondet response = Set("success", "valid_redirect", "invalid_redirect").oneOf()
    all {
      phase == "ready",
      unsafeFetch' = (unsafeFetch or not(safeTarget)),
      fetches' = fetches + 1,
      if (response == "success") all {
        phase' = "complete",
        redirects' = redirects,
        safeTarget' = safeTarget,
      } else if (response == "invalid_redirect" or redirects == 4) all {
        phase' = "blocked",
        redirects' = redirects,
        safeTarget' = safeTarget,
      } else all {
        phase' = "ready",
        redirects' = redirects + 1,
        safeTarget' = true,
      },
    }
  }

  // Completed requests remain in their final state.
  action step = any {
    fetchStep,
    all {
      phase != "ready",
      phase' = phase,
      redirects' = redirects,
      safeTarget' = safeTarget,
      unsafeFetch' = unsafeFetch,
      fetches' = fetches,
    },
  }

  val onlyValidatedTargetsFetched = not(unsafeFetch)
  val redirectLimitRespected = redirects <= 4 and fetches <= 5
}
