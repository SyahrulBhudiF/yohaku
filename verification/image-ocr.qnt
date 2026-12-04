// One invocation; size is 0, 1, 20 MiB, or 20 MiB + 1. MIME and
// detected format are abstract categories. Decode and resize are separate
// asynchronous outcomes; progress callbacks and interruption are excluded.
module image_ocr {
  var s: {
    size: int, mime: str, format: str, phase: str, prepared: bool,
    original: bool, bitmap: bool, decoded: bool, recognized: bool,
    closed: bool, badUse: bool
  }

  action init = {
    nondet bytes = Set(0, 1, 20971520, 20971521).oneOf()
    nondet mime = Set("empty", "image", "other").oneOf()
    nondet format = Set("supported", "unsupported").oneOf()
    s' = { size: bytes, mime: mime, format: format, phase: "validate",
      prepared: false, original: false, bitmap: false, decoded: false,
      recognized: false, closed: false, badUse: false }
  }

  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (s.size == 0 or s.size > 20971520 or s.mime == "other")
      "error" else "header"),
  }

  action header = {
    nondet readOk = Set(true, false).oneOf()
    all {
      s.phase == "header",
      s' = s.with("phase", if (readOk and s.format == "supported") "prepare" else "error"),
    }
  }

  action prepare = {
    nondet success = Set(true, false).oneOf()
    all {
      s.phase == "prepare",
      s' = s.with("prepared", success).with("phase", if (success) "decode" else "error"),
    }
  }

  action decode = {
    nondet result = Set("fail", "keep", "resize").oneOf()
    all {
      s.phase == "decode",
      s' = s.with("decoded", result != "fail")
        .with("original", result != "fail")
        .with("bitmap", result == "keep")
        .with("phase", if (result == "fail") "error" else if (result == "keep") "use" else "resize"),
    }
  }

  // The finally block closes the original on both resize success and failure.
  action resize = {
    nondet success = Set(true, false).oneOf()
    all {
      s.phase == "resize",
      s' = s.with("original", false).with("bitmap", success)
        .with("phase", if (success) "use" else "error"),
    }
  }

  action use = {
    nondet success = Set(true, false).oneOf()
    all {
      s.phase == "use",
      s' = s.with("recognized", true)
        .with("badUse", s.badUse or not(s.prepared and s.bitmap))
        .with("phase", if (success) "releaseSuccess" else "releaseError"),
    }
  }

  action release = all {
    s.phase == "releaseSuccess" or s.phase == "releaseError",
    s' = s.with("bitmap", false).with("original", false).with("closed", true)
      .with("phase", if (s.phase == "releaseSuccess") "done" else "error"),
  }

  action step = any {
    validate, header, prepare, decode, resize, use, release,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  val acceptedInput = not(s.prepared) or
    (s.size > 0 and s.size <= 20971520 and s.mime != "other" and s.format == "supported")
  val decodeAfterPrepare = not(s.decoded) or s.prepared
  val recognitionHasLiveBitmap = not(s.badUse)
  val noLiveImagesAtTerminal = (s.phase != "done" and s.phase != "error") or
    (not(s.original) and not(s.bitmap))
  val releaseAfterUse = not(s.closed) or s.recognized
  // Deliberately false: a valid invocation can reach recognition.
  val negativeNeverRecognizes = not(s.recognized)
}
