// Bounded policy model of src/libs/utils/image-metadata.ts, not byte parsing. Three well-formed
// pre-terminal JPEG segments or PNG chunks are processed in input order.
// Signature and JPEG SOS/EOI tail or PNG IEND are assumed retained unchanged.
// Sizes 1, 2, 3 are abstract positive whole-unit sizes, including headers.
module image_metadata {
  pure val jpegKinds = Set("APP0", "APP14", "APP2ICC", "APP2other", "APP1", "APP13", "APPother", "COM", "other")
  pure val pngKinds = Set("eXIf", "tEXt", "zTXt", "iTXt", "tIME", "IHDR", "IDAT", "other")
  pure val positions = List(0, 1, 2)

  pure def remove(format, kind) =
    if (format == "jpeg")
      Set("APP2other", "APP1", "APP13", "APPother", "COM").contains(kind)
    else
      Set("eXIf", "tEXt", "zTXt", "iTXt", "tIME").contains(kind)

  var format: str
  var input: List[str]
  var cursor: int
  // Indices represent distinct whole input parts and thus preserve identity.
  var output: List[int]
  var removedBytes: int

  action init = {
    nondet f = Set("jpeg", "png").oneOf()
    nondet a = (if (f == "jpeg") jpegKinds else pngKinds).oneOf()
    nondet b = (if (f == "jpeg") jpegKinds else pngKinds).oneOf()
    nondet c = (if (f == "jpeg") jpegKinds else pngKinds).oneOf()
    all {
      format' = f,
      input' = List(a, b, c),
      cursor' = 0,
      output' = List(),
      removedBytes' = 0,
    }
  }

  action advance(stripIcc: bool): bool = if (cursor < 3) {
    val kind = input.nth(cursor)
    val drop = remove(format, kind) or (stripIcc and format == "jpeg" and kind == "APP2ICC")
    all {
      format' = format,
      input' = input,
      cursor' = cursor + 1,
      output' = if (drop) output else output.append(cursor),
      removedBytes' = if (drop) removedBytes + cursor + 1 else removedBytes,
    }
  } else all {
    format' = format,
    input' = input,
    cursor' = cursor,
    output' = output,
    removedBytes' = removedBytes,
  }

  action step = advance(false)
  // Negative control: remove a JPEG color profile as though it were private metadata.
  action brokenStep = advance(true)

  // Retention policy is independent of the step's removal classifier.
  def retained(kind: str): bool = if (format == "jpeg")
    Set("APP0", "APP14", "APP2ICC", "other").contains(kind)
    else Set("IHDR", "IDAT", "other").contains(kind)

  val exactOutput = output == positions.foldl(List(), (acc, i) =>
    if (i < cursor and retained(input.nth(i))) acc.append(i) else acc)
  val exactRemovedBytes = removedBytes == positions.foldl(0, (sum, i) =>
    if (i < cursor and not(retained(input.nth(i)))) sum + i + 1 else sum)
  val cursorBounded = cursor >= 0 and cursor <= 3

  // Deliberately false: use as a negative control, not a desired property.
  val negativeNoRemoval = removedBytes == 0
}
