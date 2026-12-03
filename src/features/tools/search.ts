import { IMAGE_FORMATS } from "@/libs/schemas/image"
import { TOOLS, type ToolDefinition } from "./registry"

const rasterInputs = ["image", "heic", ...IMAGE_FORMATS]
const rasterOutputs = ["image", ...IMAGE_FORMATS]

// Conversion intent is directional. Do not infer it from mentions in descriptions.
const conversions: Partial<
  Record<
    NonNullable<ToolDefinition["to"]>,
    readonly (readonly [readonly string[], readonly string[]])[]
  >
> = {
  "/image/convert": [[rasterInputs, [...rasterOutputs, "svg"]]],
  "/image/svg-to-image": [[["svg"], ["image", "png", "webp"]]],
  "/image/favicon": [[rasterInputs, ["ico", "image"]]],
  "/image/to-pdf": [[rasterInputs, ["pdf"]]],
  "/image/to-text": [[["image", "png", "jpeg", "webp", "avif", "gif"], ["text"]]],
  "/pdf/to-image": [[["pdf"], rasterOutputs]],
  "/pdf/to-word": [[["pdf"], ["docx"]]],
  "/pdf/to-excel": [[["pdf"], ["xlsx"]]],
  "/pdf/to-markdown": [[["pdf"], ["markdown"]]],
  "/excel/to-pdf": [[["xlsx"], ["pdf"]]],
  "/word/to-pdf": [[["docx"], ["pdf"]]],
  "/word/to-markdown": [[["docx"], ["markdown"]]],
  "/markdown/to-word": [[["markdown"], ["docx"]]],
  "/markdown/to-pdf": [[["markdown"], ["pdf"]]],
  "/powerpoint/to-pdf": [[["pptx"], ["pdf"]]],
  "/csv-excel": [
    [["csv"], ["xlsx"]],
    [["xlsx"], ["csv"]],
  ],
  "/json-csv": [
    [["json"], ["csv"]],
    [["csv"], ["json"]],
  ],
  "/media/video-to-mp3": [[["video"], ["mp3"]]],
  "/media/video-to-gif": [[["video"], ["gif"]]],
}

const aliases = new Map(
  Object.entries({
    img: "image",
    images: "image",
    photo: "image",
    photos: "image",
    picture: "image",
    gambar: "image",
    foto: "image",
    jpg: "jpeg",
    heif: "heic",
    tif: "tiff",
    pdfs: "pdf",
    md: "markdown",
    word: "docx",
    excel: "xlsx",
    powerpoint: "pptx",
    ppt: "pptx",
    doc: "docx",
    xls: "xlsx",
    icon: "ico",
    teks: "text",
    ke: "to",
    jadi: "to",
    into: "to",
    ubah: "convert",
    konversi: "convert",
    kompres: "compress",
    putar: "rotate",
    perkecil: "shrink",
    gabung: "merge",
    pisah: "split",
  }),
)

const filler = new Set([
  "a",
  "an",
  "the",
  "my",
  "how",
  "cara",
  "please",
  "online",
  "free",
  "file",
  "files",
])

function words(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/->|→/g, " to ")
      .replace(/([a-z])2([a-z])/g, "$1 to $2")
      .match(/[a-z0-9]+/g) ?? []
  ).map((word) => aliases.get(word) ?? word)
}

function editDistance(a: string, b: string, limit: number) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let row = 1; row <= a.length; row++) {
    let diagonal = previous[0] ?? 0

    previous[0] = row
    let smallest = row

    for (let column = 1; column <= b.length; column++) {
      const above = previous[column] ?? 0

      previous[column] = Math.min(
        above + 1,
        (previous[column - 1] ?? 0) + 1,
        diagonal + (a[row - 1] === b[column - 1] ? 0 : 1),
      )
      diagonal = above
      smallest = Math.min(smallest, previous[column] ?? 0)
    }

    if (smallest > limit) return limit + 1
  }

  return previous[b.length] ?? limit + 1
}

function closestWord(word: string, candidates: readonly string[]) {
  if (word.length < 4) return null

  const limit = word.length >= 7 ? 2 : 1
  let match: string | null = null
  let distance = limit + 1

  for (const candidate of candidates) {
    if (Math.abs(candidate.length - word.length) > limit) continue

    const next = editDistance(word, candidate, limit)

    if (next < distance) {
      match = candidate
      distance = next
    }
  }

  return distance <= limit ? match : null
}

const index = TOOLS.flatMap((tool) => {
  if (!tool.to) return []

  return [
    {
      tool,
      title: words(tool.title),
      body: words(`${tool.description} ${tool.category}`),
      pairs: conversions[tool.to] ?? [],
    },
  ]
})

const conversionVocabulary = [...new Set(index.flatMap(({ pairs }) => pairs.flat(2)))]

export function searchTools(query: string) {
  const terms = words(query.replace(/^\s*how to\b/i, "")).filter((word) => !filler.has(word))
  const pair = terms.filter((word) => word !== "convert")
  const isConversion = pair.length === 3 && pair[1] === "to"
  const [rawFrom = "", , rawTo = ""] = pair

  if (terms.length === 0) return { matches: [], isConversion }

  if (isConversion) {
    const from = conversionVocabulary.includes(rawFrom)
      ? rawFrom
      : closestWord(rawFrom, conversionVocabulary)
    const to = conversionVocabulary.includes(rawTo)
      ? rawTo
      : closestWord(rawTo, conversionVocabulary)

    if (!from || !to) return { matches: [], isConversion }

    return {
      matches: index
        .filter(({ pairs }) =>
          pairs.some(([inputs, outputs]) => inputs.includes(from) && outputs.includes(to)),
        )
        .map(({ tool }) => tool),
      isConversion,
    }
  }

  const matches = index.flatMap(({ tool, title, body, pairs }) => {
    const conversionWords = pairs.flat(2)
    let score = 0

    for (const term of terms) {
      if (title.includes(term)) score += 4
      else if (terms.length === 1 && tool.id === "image-convert" && rasterInputs.includes(term))
        score += 5
      else if (body.includes(term) || conversionWords.includes(term)) score += 2
      else if (term.length >= 2 && title.some((word) => word.startsWith(term))) score += 3
      else if (tool.category === "image" && rasterInputs.includes(term)) score += 1
      else return []
    }

    if (title.join(" ") === terms.join(" ")) score += 4

    return [{ tool, score }]
  })

  if (matches.length > 0) {
    return {
      matches: matches.sort((a, b) => b.score - a.score).map(({ tool }) => tool),
      isConversion,
    }
  }

  // Only correct typos when nothing matched exactly, so a near miss cannot outrank a real tool.
  const fuzzy = index.flatMap(({ tool, title, body, pairs }) => {
    const conversionWords = pairs.flat(2)
    let score = 0

    for (const term of terms) {
      const inTitle = title.some((word) => word.startsWith(term) || closestWord(term, [word]))
      const inBody =
        body.some((word) => word.startsWith(term) || closestWord(term, [word])) ||
        conversionWords.includes(term) ||
        Boolean(closestWord(term, conversionWords))

      if (inTitle) score += 2
      else if (inBody) score += 1
      else return []
    }

    return [{ tool, score }]
  })

  return {
    matches: fuzzy.sort((a, b) => b.score - a.score).map(({ tool }) => tool),
    isConversion,
  }
}
