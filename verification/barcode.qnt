// A bounded arithmetic model, not a verification of TypeScript or of barcode images/readers.
// Inputs: all 12 EAN base digits or 11 UPC base digits in 0..9; all supplied
// check digits in 0..9; and either a base-only or full-length presentation.
// UPC ignores d11. Each input is chosen independently at initialization.
module barcode {
  pure val digits = 0.to(9)
  var d0: int
  var d1: int
  var d2: int
  var d3: int
  var d4: int
  var d5: int
  var d6: int
  var d7: int
  var d8: int
  var d9: int
  var d10: int
  var d11: int
  var ean: bool
  var full: bool
  var supplied: int

  action init = {
    nondet a = digits.oneOf()
    nondet b = digits.oneOf()
    nondet c = digits.oneOf()
    nondet d = digits.oneOf()
    nondet e = digits.oneOf()
    nondet f = digits.oneOf()
    nondet g = digits.oneOf()
    nondet h = digits.oneOf()
    nondet i = digits.oneOf()
    nondet j = digits.oneOf()
    nondet k = digits.oneOf()
    nondet l = digits.oneOf()
    nondet format = Set(true, false).oneOf()
    nondet presentation = Set(true, false).oneOf()
    nondet check = digits.oneOf()
    all {
      d0' = a, d1' = b, d2' = c, d3' = d, d4' = e, d5' = f,
      d6' = g, d7' = h, d8' = i, d9' = j, d10' = k, d11' = l,
      ean' = format, full' = presentation, supplied' = check,
    }
  }

  // No processing transitions: all possible inputs are initial states.
  action step = all {
    d0' = d0, d1' = d1, d2' = d2, d3' = d3, d4' = d4, d5' = d5,
    d6' = d6, d7' = d7, d8' = d8, d9' = d9, d10' = d10, d11' = d11,
    ean' = ean, full' = full, supplied' = supplied,
  }

  val evenSum = d0 + d2 + d4 + d6 + d8 + d10
  val oddSum = d1 + d3 + d5 + d7 + d9
  val weighted = if (ean) evenSum + 3 * (oddSum + d11) else 3 * evenSum + oddSum
  val computed = (10 - (weighted % 10)) % 10
  val accepted = not(full) or supplied == computed

  // The appended digit is a decimal digit and makes the weighted sum divisible by 10.
  val generatedChecksum = computed >= 0 and computed <= 9 and (weighted + computed) % 10 == 0
  // For full inputs acceptance is exactly the independent divisibility criterion;
  // base-only inputs are always accepted and receive computed.
  val acceptanceMatchesChecksum = accepted == (not(full) or (weighted + supplied) % 10 == 0)

  // Negative control: intentionally use the UPC weighting on EAN bases.
  val wrongEanCheck = (10 - ((3 * evenSum + oddSum + d11) % 10)) % 10
  val negativeControl = not(ean) or (weighted + wrongEanCheck) % 10 == 0
}
