// Bounded abstraction of process.ts, extract-text-rows.ts and PdfOcr.prepare.
// One conversion, three pages, at most two scanned pages, one page per batch:
// these reduced bounds exercise repeated batches and the over-limit path, not
// the production limits (100 scanned pages, four pages per batch).
// A scan step represents extraction and its callbacks atomically. Preparation
// may finish or fail independently while extraction or rendering proceeds.
// No other conversion changes the service's cached engine or quality.
module pdf_ocr {
  var s: {
    ocr: bool, phase: str, page: int, scanned: int, processed: int,
    prep: str, starts: int, joined: bool, badRecognize: bool,
    recognized: int, overlap: bool
  }

  action init = {
    nondet ocrEnabled = Set(true, false).oneOf()
    s' = { ocr: ocrEnabled, phase: "scan", page: 0, scanned: 0,
      processed: 0, prep: "none", starts: 0, joined: false,
      badRecognize: false, recognized: 0, overlap: false }
  }

  action scan = {
    nondet empty = Set(true, false).oneOf()
    all {
      s.phase == "scan", s.page < 3,
      if (empty and s.ocr) {
        if (s.scanned == 2)
          s' = s.with("page", s.page + 1).with("scanned", 3).with("phase", "error")
        else if (s.prep == "none")
          s' = s.with("page", s.page + 1).with("scanned", s.scanned + 1)
            .with("prep", "pending").with("starts", s.starts + 1)
        else
          s' = s.with("page", s.page + 1).with("scanned", s.scanned + 1)
      } else s' = s.with("page", s.page + 1),
    }
  }

  action scanDone = all {
    s.phase == "scan", s.page == 3,
    s' = s.with("phase", if (s.scanned == 0) "done" else "render"),
  }

  action prepareResult = {
    nondet result = Set("ready", "failed").oneOf()
    all {
      s.prep == "pending", s.phase != "done", s.phase != "error",
      s' = s.with("prep", result),
    }
  }

  // Rendering can fail; scoped release and image resources are not modeled.
  action render = {
    nondet success = Set(true, false).oneOf()
    all {
      s.phase == "render",
      s' = s.with("phase", if (success) "join" else "error")
        .with("overlap", s.overlap or s.prep == "pending"),
    }
  }

  // join blocks while pending and propagates the preparation failure.
  action join = all {
    s.phase == "join", s.prep != "pending", s.prep != "none",
    s' = s.with("phase", if (s.prep == "ready") "recognize" else "error")
      .with("joined", s.prep == "ready"),
  }

  action recognize = {
    nondet success = Set(true, false).oneOf()
    all {
      s.phase == "recognize",
      s' = s.with("badRecognize", s.badRecognize or not(s.joined and s.prep == "ready"))
        .with("recognized", s.recognized + 1)
        .with("processed", if (success) s.processed + 1 else s.processed)
        .with("joined", false)
        .with("phase", if (not(success)) "error"
          else if (s.processed + 1 == s.scanned) "done" else "render"),
    }
  }

  action step = any {
    scan, scanDone, prepareResult, render, join, recognize,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  val startsAtMostOnce = s.starts <= 1
  val lazyPreparation = s.starts == 0 or (s.ocr and s.scanned > 0)
  val recognitionAfterJoin = not(s.badRecognize)
  val boundedWork = s.processed <= s.scanned and s.recognized <= 2
  val limitStopsWork = s.scanned <= 2 or s.phase == "error"
  val noOcrWithoutOptIn = s.ocr or (s.starts == 0 and s.recognized == 0)
  // Deliberately false: verifies the checker can find legal render/prep overlap.
  val negativeNoOverlap = not(s.overlap)
}
