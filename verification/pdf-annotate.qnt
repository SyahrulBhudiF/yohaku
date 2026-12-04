// Models withDisplaySpace in src/features/pdf-annotate/annotate.ts for both
// page numbers and watermarks. Only origin-zero, non-square page boxes and
// integer display coordinates are modeled; PDF bytes and glyphs are excluded.
module pdf_annotate {
  type Point = { x: int, y: int }
  pure val width = 4
  pure val height = 7
  var angle: int
  var point: Point

  action init = {
    nondet rotation = Set(0, 90, 180, 270).oneOf()
    val swapped = rotation == 90 or rotation == 270
    nondet x = 0.to(if (swapped) height else width).oneOf()
    nondet y = 0.to(if (swapped) width else height).oneOf()
    all { angle' = rotation, point' = { x: x, y: y } }
  }

  action step = all { angle' = angle, point' = point }

  val inPdf = if (angle == 90) { x: width - point.y, y: point.x }
    else if (angle == 180) { x: width - point.x, y: height - point.y }
    else if (angle == 270) { x: point.y, y: height - point.x }
    else point

  // Independent viewing transform: PDF coordinates to the rotated viewport.
  def viewed(p: Point): Point =
    if (angle == 90) { x: p.y, y: width - p.x }
    else if (angle == 180) { x: width - p.x, y: height - p.y }
    else if (angle == 270) { x: height - p.y, y: p.x }
    else p

  val positionPreserved = viewed(inPdf) == point
  val staysOnPage = inPdf.x >= 0 and inPdf.x <= width and inPdf.y >= 0 and inPdf.y <= height

  // Negative control: pretending that /Rotate does not require a drawing transform.
  val negativeNoDisplayTransform = viewed(point) == point
}
