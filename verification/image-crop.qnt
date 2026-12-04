// Bounded mathematical abstraction of clampCropRect, not the TypeScript program.
// Units are hundredths: 100 = 1 and 2 = MIN_CROP_SIZE = 0.02.
// Each of x, y, width, height independently ranges over the eleven values below.
// Non-finite numbers and floating-point rounding are deliberately not modeled.
module image_crop {
  pure val inputs = Set(-100, -1, 0, 1, 2, 50, 98, 99, 100, 101, 200)
  pure def clamp(value: int, minimum: int, maximum: int): int =
    if (value < minimum) minimum else if (value > maximum) maximum else value

  pure def cropSize(value: int): int = clamp(value, 2, 100)
  pure def position(value: int, extent: int): int = clamp(value, 0, 100 - cropSize(extent))

  var x: int
  var y: int
  var width: int
  var height: int

  action init = {
    nondet x0 = inputs.oneOf()
    nondet y0 = inputs.oneOf()
    nondet w0 = inputs.oneOf()
    nondet h0 = inputs.oneOf()
    all { x' = x0, y' = y0, width' = w0, height' = h0 }
  }

  action step = all { x' = x, y' = y, width' = width, height' = height }

  val contained =
    cropSize(width) >= 2 and cropSize(width) <= 100 and
    cropSize(height) >= 2 and cropSize(height) <= 100 and
    position(x, width) >= 0 and position(x, width) + cropSize(width) <= 100 and
    position(y, height) >= 0 and position(y, height) + cropSize(height) <= 100

  val idempotent =
    cropSize(cropSize(width)) == cropSize(width) and cropSize(cropSize(height)) == cropSize(height) and
    position(position(x, width), cropSize(width)) == position(x, width) and
    position(position(y, height), cropSize(height)) == position(y, height)

  val validInputsUnchanged =
    (width >= 2 and width <= 100 and height >= 2 and height <= 100 and
      x >= 0 and x + width <= 100 and y >= 0 and y + height <= 100)
    implies (cropSize(width) == width and cropSize(height) == height and
      position(x, width) == x and position(y, height) == y)

  // Negative control: erroneously clamp x to the full image, ignoring width.
  // This must fail containment for some inputs; check separately from invariants.
  val brokenPositionContained = clamp(x, 0, 100) + cropSize(width) <= 100
}
