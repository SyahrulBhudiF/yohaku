// One invocation of pdf-compress/process.ts through the live PdfProcessor and
// qpdf.ts. MIME and case-insensitive filename tests are abstract booleans;
// sizes/pages are representative boundary values, not arbitrary integers.
// Engine operations nondeterministically succeed or fail. Failure classes
// abstract the code/message predicate in mapCompressionError. Load failures
// always map to compression errors, including invalid-password-looking ones.
// No PDF contents, actual qpdf, worker transport, caching, JS defects, output
// filename, Blob construction, cancellation, concurrency or compression ratio
// are modeled. Assumes every operation terminates and service lookup succeeds.
module pdf_compress {
  var s: {
    mime: bool, suffix: bool, size: int, pages: int, password: bool,
    phase: str, error: str, loaded: bool, infoCalled: bool,
    compressCalled: bool, infoPassword: bool, compressPassword: bool,
    outputSize: int, inputBytes: int, outputBytes: int, resultPages: int
  }

  action init = {
    nondet mime = Set(true, false).oneOf()
    nondet suffix = Set(true, false).oneOf()
    nondet inputSize = Set(0, 1, 31457280, 31457281).oneOf()
    nondet pages = Set(0, 1, 2000, 2001).oneOf()
    nondet password = Set(true, false).oneOf()
    s' = { mime: mime, suffix: suffix, size: inputSize, pages: pages, password: password,
      phase: "validate", error: "none", loaded: false, infoCalled: false,
      compressCalled: false, infoPassword: false, compressPassword: false,
      outputSize: 0, inputBytes: 0, outputBytes: 0, resultPages: 0 }
  }

  action validate = all {
    s.phase == "validate",
    s' = if (not(s.mime or s.suffix)) s.with("phase", "error").with("error", "invalidFile")
      else if (s.size == 0 or s.size > 31457280)
        s.with("phase", "error").with("error", "size")
      else s.with("phase", "load"),
  }

  action load = {
    nondet success = Set(true, false).oneOf()
    all { s.phase == "load", s' = if (success)
      s.with("loaded", true).with("phase", "info")
      else s.with("phase", "error").with("error", "load") }
  }

  // "password" represents either INVALID_PASSWORD code or a matching message.
  action info = {
    nondet outcome = Set("ok", "password", "other").oneOf()
    all { s.phase == "info", s' = s.with("infoCalled", true)
      .with("infoPassword", s.password)
      .with("phase", if (outcome == "ok") "compress" else "error")
      .with("error", if (outcome == "ok") "none" else outcome) }
  }

  action compress = {
    nondet outcome = Set("password", "other", "empty", "nonempty").oneOf()
    all { s.phase == "compress", s' = s.with("compressCalled", true)
      .with("compressPassword", s.password)
      .with("outputSize", if (outcome == "nonempty") 1 else 0)
      .with("phase", if (outcome == "nonempty") "pageCheck" else "error")
      .with("error", if (outcome == "nonempty") "none" else outcome) }
  }

  // Page limit is checked only after compression and the nonempty result gate.
  action pageCheck = all {
    s.phase == "pageCheck",
    s' = if (s.pages > 2000) s.with("phase", "error").with("error", "pages")
      else s.with("phase", "done").with("inputBytes", s.size)
        .with("outputBytes", s.outputSize).with("resultPages", s.pages),
  }

  action step = any {
    validate, load, info, compress, pageCheck,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  def valid: bool = (s.mime or s.suffix) and s.size > 0 and s.size <= 31457280
  val validation = s.phase == "validate" or
    (if (not(s.mime or s.suffix)) s.phase == "error" and s.error == "invalidFile"
     else if (s.size == 0 or s.size > 31457280) s.phase == "error" and s.error == "size"
     else s.error != "invalidFile" and s.error != "size")
  val callOrder = (not(s.loaded) or valid) and (not(s.infoCalled) or s.loaded) and
    (not(s.compressCalled) or s.infoCalled)
  val forwardedPassword = (not(s.infoCalled) or s.infoPassword == s.password) and
    (not(s.compressCalled) or s.compressPassword == s.password)
  val errorStages = (s.error != "load" or (valid and not(s.loaded))) and
    (s.error != "password" and s.error != "other" or s.infoCalled) and
    (s.error != "empty" or (s.compressCalled and s.outputSize == 0)) and
    (s.error != "pages" or (s.compressCalled and s.outputSize > 0 and s.pages > 2000))
  val resultContract = s.phase != "done" or
    (valid and s.compressCalled and s.outputSize > 0 and s.pages <= 2000 and
     s.inputBytes == s.size and s.outputBytes == s.outputSize and s.resultPages == s.pages)

  // Deliberately false: a successful info call does not preclude compression
  // of an over-limit document. Used to check for a reachable counterexample.
  val negativePageLimitBeforeCompression = not(s.compressCalled and s.pages > 2000)
}
