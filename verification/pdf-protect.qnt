// Bounded control-flow abstraction of pdf-protect/process.ts, PdfProcessor's
// live layer, and qpdf.ts protectPdf/unlockPdf. One invocation, immutable input.
// Sizes and password lengths include both sides of each real boundary. File
// type/name classification and confirmation equality are abstract booleans.
// Schema decoding is assumed to receive strings; non-string inputs are omitted.
// Engine loading/calls may fail; a successful call may return an empty output.
// A nonempty qpdf output is NOT assumed to be encrypted, decrypted, or safe.
// No cryptography, PDF parsing, worker transport, cancellation, concurrent UI
// mutations, or actual TypeScript execution is verified.
module pdf_protect {
  var s: {
    mode: str, pdf: bool, size: int, length: int, matches: bool,
    phase: str, called: bool, userPassword: bool, ownerPassword: bool,
    bits: int, outputSize: int
  }

  action init = {
    nondet mode = Set("protect", "unlock").oneOf()
    nondet pdf = Set(true, false).oneOf()
    nondet inputSize = Set(0, 1, 31457280, 31457281).oneOf()
    nondet passwordLength = Set(0, 1, 7, 8, 128, 129).oneOf()
    nondet matches = Set(true, false).oneOf()
    s' = { mode: mode, pdf: pdf, size: inputSize, length: passwordLength, matches: matches,
      phase: "validate", called: false, userPassword: false,
      ownerPassword: false, bits: 0, outputSize: 0 }
  }

  // The actual ordering is file, schema, then protect-only confirmation.
  action validate = all {
    s.phase == "validate",
    s' = s.with("phase", if (not(s.pdf) or s.size == 0 or s.size > 31457280)
      "error" else if (s.length > 128 or
        (s.mode == "protect" and s.length < 8) or
        (s.mode == "unlock" and s.length < 1)) "error"
      else if (s.mode == "protect" and not(s.matches)) "error" else "load"),
  }

  action load = {
    nondet success = Set(true, false).oneOf()
    all { s.phase == "load", s' = s.with("phase", if (success) "call" else "error") }
  }

  // Flags record forwarding the same provided password as each qpdf argument;
  // unlock passes it only as the decrypt password (userPassword here).
  action call = {
    nondet result = Set("failure", "empty", "nonempty").oneOf()
    all {
      s.phase == "call",
      s' = s.with("called", true).with("userPassword", true)
        .with("ownerPassword", s.mode == "protect")
        .with("bits", if (s.mode == "protect") 256 else 0)
        .with("outputSize", if (result == "nonempty") 1 else 0)
        .with("phase", if (result == "nonempty") "done" else "error"),
    }
  }

  action step = any {
    validate, load, call,
    all { s.phase == "done" or s.phase == "error", s' = s },
  }

  def validInput: bool = s.pdf and s.size > 0 and s.size <= 31457280 and
    s.length <= 128 and (if (s.mode == "protect") s.length >= 8 and s.matches
      else s.length >= 1)

  val callsOnlyValid = not(s.called) or validInput
  val validationCorrect = s.phase == "validate" or validInput or s.phase == "error"
  val qpdfArguments = not(s.called) or (s.userPassword and
    (if (s.mode == "protect") s.ownerPassword and s.bits == 256
     else not(s.ownerPassword) and s.bits == 0))
  val outputRequiresNonemptyCall = s.phase != "done" or (s.called and s.outputSize > 0)

  // False: a valid file/password alone does not suffice if confirmation differs.
  val negativeConfirmationIgnored = s.phase == "validate" or s.mode != "protect" or
    not(s.pdf and s.size > 0 and s.size <= 31457280 and s.length >= 8 and s.length <= 128) or
    s.phase != "error" or s.matches
}
