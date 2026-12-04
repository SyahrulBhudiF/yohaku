// Bounded model of the form boundary and generateQrCode's text/format decisions.
// Each record is one concrete family of JS strings, represented by its raw
// UTF-16 code-unit length and its already-trimmed UTF-8 byte length. Only ASCII
// space is trimmed in these examples; no general trim or encoder is modeled.
// a, é, € and 😀 encode as 1, 2, 3 and 4 UTF-8 bytes respectively; 😀 uses
// two UTF-16 code units. The records include the exact 2048 boundaries and
// rejection from multibyte text even when the form accepts the raw length.
// Inputs are valid format literals only; direct callers can bypass the form.
// The encoder may independently fail on valid input; success assumes the
// library produces the requested kind and the result schema accepts it. The
// schema itself only checks strings and the format literal, not URL contents.
// No actual JS, Unicode trim/encoding, malformed surrogates, QR capacity,
// image bytes, decoding/scanning, or roundtrip behavior is verified.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre; export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
// pnpm exec quint verify verification/qr-code.qnt --main qr_code --server-endpoint localhost:8829 --invariants validationContract selectionContract --max-steps 2
// Negative control (expected failure):
// pnpm exec quint verify verification/qr-code.qnt --main qr_code --server-endpoint localhost:8829 --invariant negativeCharsAreBytes --max-steps 2
module qr_code {
  // name labels concrete raw strings; lengths below are not generated strings.
  pure val samples = Set(
    { name: "empty", units: 0, bytes: 0 },
    { name: "space", units: 1, bytes: 0 },
    { name: "padded-a", units: 3, bytes: 1 },
    { name: "ascii-2048", units: 2048, bytes: 2048 },
    { name: "ascii-2049", units: 2049, bytes: 2049 },
    { name: "padded-ascii-2048", units: 2050, bytes: 2048 },
    { name: "e-1024", units: 1024, bytes: 2048 },
    { name: "e-1025", units: 1025, bytes: 2050 },
    { name: "euro-683", units: 683, bytes: 2049 },
    { name: "emoji-512", units: 1024, bytes: 2048 },
    { name: "emoji-513", units: 1026, bytes: 2052 }
  )
  type Sample = { name: str, units: int, bytes: int }
  var sample: Sample
  var format: str
  var viaForm: bool
  var librarySucceeds: bool
  var phase: str
  var outcome: str
  var selected: str
  var extension: str

  action init = {
    nondet s = samples.oneOf()
    nondet f = Set("png", "svg").oneOf()
    nondet form = Set(true, false).oneOf()
    nondet succeeds = Set(true, false).oneOf()
    all {
      sample' = s, format' = f, viaForm' = form, librarySucceeds' = succeeds,
      phase' = "ready", outcome' = "pending", selected' = "none", extension' = "none",
    }
  }

  action step = all {
    sample' = sample, format' = format, viaForm' = viaForm,
    librarySucceeds' = librarySucceeds,
    if (phase == "ready") all {
      phase' = "done",
      if (viaForm and (sample.units < 1 or sample.units > 2048)) all {
        outcome' = "form-rejected", selected' = "none", extension' = "none",
      } else if (sample.bytes == 0) all {
        outcome' = "empty", selected' = "none", extension' = "none",
      } else if (sample.bytes > 2048) all {
        outcome' = "too-large", selected' = "none", extension' = "none",
      } else all {
        selected' = if (format == "svg") "svg" else "png",
        outcome' = if (librarySucceeds) "success" else "library-failure",
        extension' = if (librarySucceeds) format else "none",
      },
    } else all {
      phase' = phase, outcome' = outcome, selected' = selected, extension' = extension,
    },
  }

  // Independently specify the gate, including the form's raw-length check.
  val validationContract = phase != "done" or all {
    (outcome == "form-rejected") == (viaForm and (sample.units == 0 or sample.units > 2048)),
    (outcome == "empty") == ((not(viaForm) or (sample.units >= 1 and sample.units <= 2048)) and sample.bytes == 0),
    (outcome == "too-large") == ((not(viaForm) or (sample.units >= 1 and sample.units <= 2048)) and sample.bytes > 2048),
    (outcome == "success" or outcome == "library-failure") ==
      ((not(viaForm) or (sample.units >= 1 and sample.units <= 2048)) and sample.bytes > 0 and sample.bytes <= 2048),
  }
  val selectionContract = phase != "done" or all {
    if (outcome == "success" or outcome == "library-failure") selected == format else selected == "none",
    if (outcome == "success") extension == format else extension == "none",
    if (outcome == "success") librarySucceeds else true,
    if (outcome == "library-failure") not(librarySucceeds) else true,
  }

  // Deliberately false: the form's UTF-16 limit does not imply the UTF-8 limit.
  val negativeCharsAreBytes = phase != "done" or not(viaForm) or
    sample.units > 2048 or sample.units == 0 or outcome != "too-large"

  val sawSvg = phase == "done" and outcome == "success" and selected == "svg"
  val sawPng = phase == "done" and outcome == "success" and selected == "png"
  val sawTrimmedEmpty = phase == "done" and viaForm and outcome == "empty"
  val sawMultibyteRejected = phase == "done" and viaForm and outcome == "too-large"
  val sawDirectBypass = phase == "done" and not(viaForm) and sample.name == "padded-ascii-2048" and outcome == "success"
}
