// Bounded abstraction of the non-tiled branch of watermarkPlacements in
// src/libs/utils/watermark.ts, not an execution of TypeScript. Each image and
// mark dimension independently ranges over {1, 10, 25, 50, 100} pixels; each
// axis independently selects left/top, middle, or right/bottom (nine anchors).
// Coordinates are doubled so halves are exact. The margin table is exactly
// Math.round(min(width, height) * 0.04) on this domain. All dimensions are
// already >= 1, so the implementation's clamps are identities.
//
// The checked rectangle is the unrotated nominal mark rectangle centered at
// the returned point. For rectangles fitting inside the image with margins,
// it must retain those margins on all sides. Oversized rectangles are allowed
// as inputs but excluded from this implication: the code does not clamp them.
// This does not establish visible text glyph bounds, rotated containment,
// tiled coverage, canvas rendering, actual JS floating-point behavior, or
// correctness of measured text/logo dimensions. The model uses ideal integers.
//
// Example (Java 21 and a distinct unused Apalache port):
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH \
// pnpm exec quint verify verification/image-watermark.qnt --main image_watermark \
// --invariants marginContainment anchorCoordinates --max-steps 1 --server-endpoint localhost:8849
// Run each negative control separately; it must find a counterexample.
module image_watermark {
  pure val dimensions = Set(1, 10, 25, 50, 100)
  pure val anchors = Set(0, 1, 2)
  var width: int
  var height: int
  var markWidth: int
  var markHeight: int
  var horizontal: int
  var vertical: int

  action init = {
    nondet w = dimensions.oneOf()
    nondet h = dimensions.oneOf()
    nondet mw = dimensions.oneOf()
    nondet mh = dimensions.oneOf()
    nondet x = anchors.oneOf()
    nondet y = anchors.oneOf()
    all { width' = w, height' = h, markWidth' = mw, markHeight' = mh,
      horizontal' = x, vertical' = y }
  }
  action step = all { width' = width, height' = height, markWidth' = markWidth,
    markHeight' = markHeight, horizontal' = horizontal, vertical' = vertical }

  val smaller = if (width < height) width else height
  val margin = if (smaller == 100) 4 else if (smaller == 50) 2 else if (smaller == 25) 1 else 0
  val x = if (horizontal == 0) 2 * margin + markWidth
          else if (horizontal == 2) 2 * width - 2 * margin - markWidth else width
  val y = if (vertical == 0) 2 * margin + markHeight
          else if (vertical == 2) 2 * height - 2 * margin - markHeight else height
  val fits = markWidth + 2 * margin <= width and markHeight + 2 * margin <= height

  val marginContainment = fits implies (
    x - markWidth >= 2 * margin and x + markWidth <= 2 * (width - margin) and
    y - markHeight >= 2 * margin and y + markHeight <= 2 * (height - margin))

  // Independent edge-distance specification for all three axis selections,
  // including marks larger than the image.
  val anchorCoordinates =
    (if (horizontal == 0) x - markWidth == 2 * margin
     else if (horizontal == 2) 2 * width - x - markWidth == 2 * margin
     else x == width) and
    (if (vertical == 0) y - markHeight == 2 * margin
     else if (vertical == 2) 2 * height - y - markHeight == 2 * margin
     else y == height)

  // Wrong implementations: omit the horizontal margin, or omit half the
  // width from the left-anchor center. Both must violate their specification.
  val badMarginX = if (horizontal == 0) markWidth
                   else if (horizontal == 2) 2 * width - markWidth else width
  val negativeMargin = fits implies (
    badMarginX - markWidth >= 2 * margin and badMarginX + markWidth <= 2 * (width - margin))
  val badLeftX = if (horizontal == 0) 2 * margin else x
  val negativeHalfWidth = fits implies (
    badLeftX - markWidth >= 2 * margin and badLeftX + markWidth <= 2 * (width - margin))
}
