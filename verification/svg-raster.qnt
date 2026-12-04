// Bounded gate model of svg-to-image-process.ts, not a security proof.
// One invocation; byte sizes at both limits and their immediate neighbors;
// extension and MIME matches are independent. File.text, DOMPurify, XML parsing,
// and the reference scan are abstracted as independently chosen outcomes.
// `attrBlocked` means the post-sanitization scan finds href, xlink:href, or src
// with a nonempty value not starting exactly with # or data:image/.
// `styleBlocked` means an inline style or style element matches the source's
// url(...) regex or @import regex. These are assumed categorizations of the
// *actual implementation's scan*, not assertions that all external references
// or unsafe XML are detected. Sanitizer behavior, actual XML/URLs/CSS, browser
// rendering, resource fetching, and output dimensions are not modeled.
// The process does not itself validate the form schema's width/quality/format.
// A successful raster is abstracted as passing all gates; failures later in
// rasterization and output decoding are omitted. This verifies the model only.
//
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/svg-raster.qnt --main svg_raster --server-endpoint localhost:8897 --invariants acceptedOnlyAfterGates rejectsInvalid --max-steps 1
// Negative control: deliberately ignore style scan; expect a counterexample:
// JAVA_HOME='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre' PATH='/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin':"$PATH" pnpm exec quint verify verification/svg-raster.qnt --main svg_raster --server-endpoint localhost:8897 --step brokenStep --invariants acceptedOnlyAfterGates --max-steps 1
module svg_raster {
  var bytes: int
  var extension: bool
  var mime: bool
  var readOk: bool
  var sanitizeOk: bool
  var parserError: bool
  var svgRoot: bool
  var attrBlocked: bool
  var styleBlocked: bool
  var state: str

  action init = {
    nondet b = Set(0, 1, 5242880, 5242881).oneOf()
    nondet e = Set(true, false).oneOf()
    nondet m = Set(true, false).oneOf()
    nondet r = Set(true, false).oneOf()
    nondet s = Set(true, false).oneOf()
    nondet p = Set(true, false).oneOf()
    nondet root = Set(true, false).oneOf()
    nondet a = Set(true, false).oneOf()
    nondet st = Set(true, false).oneOf()
    all {
      bytes' = b, extension' = e, mime' = m, readOk' = r,
      sanitizeOk' = s, parserError' = p, svgRoot' = root,
      attrBlocked' = a, styleBlocked' = st, state' = "pending",
    }
  }

  val fileOk = bytes > 0 and bytes <= 5242880 and (extension or mime)
  val gatesOk = fileOk and readOk and sanitizeOk and not(parserError) and
    svgRoot and not(attrBlocked) and not(styleBlocked)

  action advance(broken) = all {
    bytes' = bytes, extension' = extension, mime' = mime, readOk' = readOk,
    sanitizeOk' = sanitizeOk, parserError' = parserError, svgRoot' = svgRoot,
    attrBlocked' = attrBlocked, styleBlocked' = styleBlocked,
    state' = if (state != "pending") state else if (
      fileOk and readOk and sanitizeOk and not(parserError) and svgRoot and
      not(attrBlocked) and (broken or not(styleBlocked))
    ) "accepted" else "rejected",
  }
  action step = advance(false)
  action brokenStep = advance(true)

  val acceptedOnlyAfterGates = state == "accepted" implies gatesOk
  val rejectsInvalid = state == "rejected" implies not(gatesOk)
}
