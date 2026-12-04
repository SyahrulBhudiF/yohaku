// Exact rational abstraction of packages/image-pdf-core/src/layout.rs, not Rust.
// Width and height independently range over {1, 2, 3, 10, 100, 1000};
// a4 selects "a4", false represents every other page_size string. All 72
// initial combinations are checked; step stutters. Dimensions are positive,
// as required by decoding, and small enough to be represented exactly as f32.
//
// Constants use hundredths of a PDF point. Scale is represented as num/den,
// and all coordinates below are multiplied by 2*den, avoiding division and
// retaining exact half-centipoint positions. The min selection is cross-multiplied.
// This models ideal real arithmetic with the decimal constants, NOT f32: Rust
// rounds constants, divisions, products, subtractions, and casts to f32. Thus
// even exact containment/orientation here does not establish those properties
// bit-for-bit in Rust. Zero/large u32 dimensions, NaN/infinity, output encoding,
// PDF rendering, multiple pages, and the actual Rust/WASM runtime are excluded.
//
// Run with Java 21 and an unused Apalache port, for example:
// export JAVA_HOME=/tmp/yohaku-jdk/jdk-21.0.13.1+2-jre
// export PATH="$JAVA_HOME/bin:$PATH"
//   pnpm exec quint verify verification/image-pdf-layout.qnt --main image_pdf_layout \
//   --invariants containment orientation --max-steps 1 --server-endpoint localhost:8837
// Check negativeControl separately: it must produce a counterexample.
module image_pdf_layout {
  pure val dimensions = Set(1, 2, 3, 10, 100, 1000)
  var width: int
  var height: int
  var a4: bool

  action init = {
    nondet w = dimensions.oneOf()
    nondet h = dimensions.oneOf()
    nondet mode = Set(true, false).oneOf()
    all { width' = w, height' = h, a4' = mode }
  }
  action step = all { width' = width, height' = height, a4' = a4 }

  val landscape = width > height
  val a4Width = if (landscape) 84189 else 59528
  val a4Height = if (landscape) 59528 else 84189
  val availWidth = a4Width - 4800
  val availHeight = a4Height - 4800
  val widthLimited = availWidth * height <= availHeight * width
  val num = if (a4) (if (widthLimited) availWidth else availHeight) else 84200
  val den = if (a4) (if (widthLimited) width else height) else (if (landscape) width else height)

  // Coordinates and extents share the implicit denominator 2*den.
  val drawW = 2 * width * num
  val drawH = 2 * height * num
  val pageW = if (a4) 2 * a4Width * den else drawW
  val pageH = if (a4) 2 * a4Height * den else drawH
  val x = if (a4) a4Width * den - width * num else 0
  val y = if (a4) a4Height * den - height * num else 0

  val containment =
    den > 0 and drawW > 0 and drawH > 0 and
    x >= 0 and y >= 0 and x + drawW <= pageW and y + drawH <= pageH and
    (a4 implies (x >= 2400 * 2 * den and y >= 2400 * 2 * den))

  val orientation =
    (landscape implies (pageW > pageH and drawW > drawH)) and
    (width < height implies (pageW < pageH and drawW < drawH)) and
    (width == height implies (drawW == drawH and (if (a4) pageW < pageH else pageW == pageH)))

  // Negative control: select the larger, instead of the smaller, A4 scale.
  val badNum = if (widthLimited) availHeight else availWidth
  val badDen = if (widthLimited) height else width
  val negativeControl = not(a4) or (
    width * badNum <= a4Width * badDen and height * badNum <= a4Height * badDen)
}
