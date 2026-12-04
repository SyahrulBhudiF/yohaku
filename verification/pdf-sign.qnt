// Bounded ideal-arithmetic abstraction of the placement guard and drawImage
// geometry in src/libs/utils/pdf/sign.ts; process.ts delegates to the service.
// One placement: pages 0..3, page counts 1..2, each rectangle component in
// {-1,0,1,2,3,4,5}/4, intersection dimensions in {1,2,5}, and each supported
// rotation. Origins are relative to the intersection's lower-left corner.
// The page array is assumed dense, the crop/media intersection positive and
// finite, and pdf-lib's positive rotation counterclockwise about the drawImage
// origin. All arithmetic is exact integers scaled by four, not JS float64.
// The model does not execute TypeScript, check NaN/infinity/fractional page
// numbers, derive boxes, model PNGs, multiple placements, load/save failures,
// encryption, or establish pdf-lib's renderer semantics. It checks containment,
// not exact correspondence with the user's displayed rectangle.
//
// JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre PATH=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre/bin:$PATH pnpm exec quint verify verification/pdf-sign.qnt --main pdf_sign --invariants contained --max-steps 1 --server-endpoint localhost:8873
// Replace contained with negativeMissingHeight; a counterexample is expected.
module pdf_sign {
  pure val components = Set(-1, 0, 1, 2, 3, 4, 5)
  var page: int
  var count: int
  var x: int
  var y: int
  var width: int
  var height: int
  var boxWidth: int
  var boxHeight: int
  var rotation: int

  action init = {
    nondet p = Set(0, 1, 2, 3).oneOf()
    nondet n = Set(1, 2).oneOf()
    nondet px = components.oneOf()
    nondet py = components.oneOf()
    nondet w = components.oneOf()
    nondet h = components.oneOf()
    nondet bw = Set(1, 2, 5).oneOf()
    nondet bh = Set(1, 2, 5).oneOf()
    nondet r = Set(0, 90, 180, 270).oneOf()
    all { page' = p, count' = n, x' = px, y' = py, width' = w, height' = h,
      boxWidth' = bw, boxHeight' = bh, rotation' = r }
  }
  action step = all { page' = page, count' = count, x' = x, y' = y,
    width' = width, height' = height, boxWidth' = boxWidth, boxHeight' = boxHeight,
    rotation' = rotation }

  val accepted = page >= 1 and page <= count and x >= 0 and y >= 0 and
    width > 0 and height > 0 and x + width <= 4 and y + height <= 4
  val sideways = rotation == 90 or rotation == 270
  val drawWidth = width * (if (sideways) boxHeight else boxWidth)
  val drawHeight = height * (if (sideways) boxWidth else boxHeight)
  val originX = if (rotation == 90) (y + height) * boxWidth
    else if (rotation == 180) (4 - x) * boxWidth
    else if (rotation == 270) (4 - y - height) * boxWidth else x * boxWidth
  val originY = if (rotation == 90) x * boxHeight
    else if (rotation == 180) (y + height) * boxHeight
    else if (rotation == 270) (4 - x) * boxHeight else (4 - y - height) * boxHeight

  // Bounding edges after rotating the width/height vectors about the origin.
  val left = originX - (if (rotation == 90) drawHeight else if (rotation == 180) drawWidth else 0)
  val right = originX + (if (rotation == 0) drawWidth else if (rotation == 270) drawHeight else 0)
  val bottom = originY - (if (rotation == 180) drawHeight else if (rotation == 270) drawWidth else 0)
  val top = originY + (if (rotation == 0) drawHeight else if (rotation == 90) drawWidth else 0)
  val contained = accepted implies (left >= 0 and right <= 4 * boxWidth and
    bottom >= 0 and top <= 4 * boxHeight)

  // Mutant: omit subtracting height from the unrotated top-left origin.
  val badTop = if (rotation == 0) (4 - y) * boxHeight + drawHeight else top
  val negativeMissingHeight = accepted implies (badTop <= 4 * boxHeight)
}
