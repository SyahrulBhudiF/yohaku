import { Effect, Match, Option } from "effect"

import type { ToolDefinition } from "@/features/tools/registry"
import { IMAGE_FORMATS } from "@/libs/schemas/image"

const rasterInputs = ["image", "heic", ...IMAGE_FORMATS]
const rasterOutputs = ["image", ...IMAGE_FORMATS]
const browserRaster = ["png", "jpeg", "webp"]
const scanRaster = [...browserRaster, "avif", "gif"]

// Conversion intent is directional. Do not infer it from mentions in descriptions.
const conversions: Partial<
  Record<
    NonNullable<ToolDefinition["to"]>,
    readonly (readonly [readonly string[], readonly string[]])[]
  >
> = {
  "/image/convert": [[rasterInputs, [...rasterOutputs, "svg"]]],
  "/image/svg-to-image": [[["svg"], ["image", "png", "webp"]]],
  "/image/favicon": [[["image", ...browserRaster, "avif"], ["ico"]]],
  "/image/to-pdf": [[rasterInputs, ["pdf"]]],
  "/image/to-text": [[["image", ...scanRaster], ["text"]]],
  "/pdf/to-image": [[["pdf"], rasterOutputs]],
  "/pdf/to-word": [[["pdf"], ["docx"]]],
  "/pdf/to-excel": [[["pdf"], ["xlsx"]]],
  "/pdf/to-markdown": [[["pdf"], ["markdown"]]],
  "/excel/to-pdf": [[["xlsx", "xlsm"], ["pdf"]]],
  "/word/to-pdf": [[["docx"], ["pdf"]]],
  "/word/to-markdown": [[["docx"], ["markdown"]]],
  "/markdown/to-word": [[["markdown"], ["docx"]]],
  "/markdown/to-pdf": [[["markdown"], ["pdf"]]],
  "/powerpoint/to-pdf": [[["pptx"], ["pdf"]]],
  "/csv-excel": [
    [["csv"], ["xlsx"]],
    [["xlsx", "xls"], ["csv"]],
  ],
  "/json-csv": [
    [["json"], ["csv"]],
    [["csv"], ["json"]],
  ],
  "/media/video-to-mp3": [[["video"], ["mp3"]]],
  "/media/video-to-gif": [[["video"], ["gif"]]],
}

// These tools read images without advertising a dedicated format conversion.
const imageFormats: Partial<Record<NonNullable<ToolDefinition["to"]>, readonly string[]>> = {
  "/image/compress": rasterInputs,
  "/image/batch-compress": rasterInputs,
  "/image/resize": rasterInputs,
  "/image/watermark": browserRaster,
  "/image/remove-background": browserRaster,
  "/image/remove-metadata": ["png", "jpeg"],
  "/barcode": scanRaster,
  "/qr-code": scanRaster,
}

const concreteFormats = new Set(["heic", "svg", "ico", ...IMAGE_FORMATS])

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
    scanned: "scan",
    scanning: "scan",
  }),
)

// Only product and format names get prefix aliases. Action aliases such as
// "kompres" would make short queries mean something the user did not type.
const prefixAliasTargets = new Set([
  "docx",
  "xlsx",
  "pptx",
  "jpeg",
  "heic",
  "tiff",
  "pdf",
  "markdown",
  "text",
])

const aliasPrefixes = (() => {
  const prefixes = new Map<string, string>()
  const ambiguous = new Set<string>()

  for (const [alias, canonical] of aliases) {
    if (!prefixAliasTargets.has(canonical) || alias.length < 3) continue

    for (let length = 2; length <= alias.length; length++) {
      const prefix = alias.slice(0, length)

      if (ambiguous.has(prefix)) continue

      const existing = prefixes.get(prefix)

      if (existing !== undefined && existing !== canonical) {
        prefixes.delete(prefix)
        ambiguous.add(prefix)
      } else {
        prefixes.set(prefix, canonical)
      }
    }
  }

  return prefixes
})()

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
      .replace(/\bbar\s+codes?\b/g, "barcode")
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

function matchesTypo(word: string, candidate: string) {
  if (word.length < 4) return false

  const limit = word.length >= 7 ? 2 : 1

  return (
    Math.abs(candidate.length - word.length) <= limit &&
    editDistance(word, candidate, limit) <= limit
  )
}

function deletionVariants(word: string, limit: number) {
  const variants = new Set<string>([word])
  let frontier = [word]

  for (let distance = 0; distance < limit; distance++) {
    const next: string[] = []

    for (const value of frontier) {
      for (let index = 0; index < value.length; index++) {
        const variant = value.slice(0, index) + value.slice(index + 1)

        if (variant.length === 0 || variants.has(variant)) continue

        variants.add(variant)
        next.push(variant)
      }
    }

    frontier = next
  }

  return variants
}

const conversionIntent = Match.type<{
  length: number
  from: string | undefined
  separator: string | undefined
  to: string | undefined
}>().pipe(
  Match.when(
    { length: 3, from: Match.string, separator: "to", to: Match.string },
    ({ from, to }) => ({ from, to }),
  ),
  Match.option,
)

type Entry = {
  readonly tool: ToolDefinition
  readonly title: readonly string[]
  readonly keywords: readonly string[]
  readonly body: readonly string[]
  readonly formats: ReadonlySet<string>
  readonly pairs: readonly (readonly [readonly string[], readonly string[]])[]
}

type SearchIndex = {
  readonly tools: readonly ToolDefinition[]
  readonly toolCount: number
  readonly tokenCount: number
  readonly vocabulary: readonly string[]
  readonly tokenIds: ReadonlyMap<string, number>
  readonly titleStart: Uint32Array
  readonly titleIds: Uint16Array
  readonly baseRows: Uint8Array
  readonly bodyRows: Uint8Array
  readonly formatSupport: Uint8Array
  readonly sortedTokenIds: Uint16Array
  readonly maxTokenLength: number
  readonly deleteIndex: ReadonlyMap<string, Uint16Array>
  readonly imageConvertIndex: number
  readonly conversionVocabulary: ReadonlySet<string>
  readonly pairIndex: ReadonlyMap<string, number>
  readonly pairSupport: Uint8Array
  readonly resolveTerm: (term: string) => Option.Option<string>
}

const pairKey = (from: string, to: string) => `${from}\u0000${to}`

function buildIndex(tools: readonly ToolDefinition[]): SearchIndex {
  const entries: Entry[] = []

  for (const tool of tools) {
    if (!tool.to) continue

    const pairs = conversions[tool.to] ?? []

    entries.push({
      tool,
      title: words(tool.title),
      keywords: (tool.keywords ?? []).flatMap(words),
      body: words(`${tool.description} ${tool.category}`),
      formats: new Set([...pairs.flat(2), ...(imageFormats[tool.to] ?? [])]),
      pairs,
    })
  }

  const vocabulary: string[] = []
  const tokenIds = new Map<string, number>()

  const intern = (token: string) => {
    const existing = tokenIds.get(token)

    if (existing !== undefined) return existing

    const id = vocabulary.length

    vocabulary.push(token)
    tokenIds.set(token, id)

    return id
  }

  const toolCount = entries.length
  const titleIdRows: number[][] = []
  const keywordIdRows: number[][] = []
  const bodyIdRows: number[][] = []
  const formatIdRows: number[][] = []
  const conversionVocabulary = new Set<string>()
  const pairIndex = new Map<string, number>()
  const pairSupport: number[] = []

  for (const [toolIndex, entry] of entries.entries()) {
    titleIdRows.push(entry.title.map(intern))
    keywordIdRows.push(entry.keywords.map(intern))
    bodyIdRows.push(entry.body.map(intern))
    formatIdRows.push([...entry.formats].map(intern))

    for (const [inputs, outputs] of entry.pairs) {
      for (const input of inputs) {
        conversionVocabulary.add(input)

        for (const output of outputs) {
          conversionVocabulary.add(output)

          const key = pairKey(input, output)
          let pair = pairIndex.get(key)

          if (pair === undefined) {
            pair = pairIndex.size
            pairIndex.set(key, pair)

            for (let index = 0; index < toolCount; index++) pairSupport.push(0)
          }

          pairSupport[pair * toolCount + toolIndex] = 1
        }
      }
    }
  }

  const titleStart = new Uint32Array(toolCount + 1)
  const titleIds: number[] = []

  for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
    titleStart[toolIndex] = titleIds.length

    for (const tokenId of titleIdRows[toolIndex] ?? []) titleIds.push(tokenId)
  }

  titleStart[toolCount] = titleIds.length

  const tokenCount = vocabulary.length
  const baseRows = new Uint8Array(tokenCount * toolCount)
  const bodyRows = new Uint8Array(tokenCount * toolCount)
  const formatSupport = new Uint8Array(tokenCount * toolCount)

  for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
    for (const tokenId of titleIdRows[toolIndex] ?? []) {
      baseRows[tokenId * toolCount + toolIndex] = 6
    }

    for (const tokenId of keywordIdRows[toolIndex] ?? []) {
      const index = tokenId * toolCount + toolIndex

      if (baseRows[index] === 0) baseRows[index] = 5
    }

    for (const tokenId of bodyIdRows[toolIndex] ?? []) {
      const index = tokenId * toolCount + toolIndex

      bodyRows[index] = 1

      if (baseRows[index] === 0) baseRows[index] = 3
    }

    for (const tokenId of formatIdRows[toolIndex] ?? []) {
      const index = tokenId * toolCount + toolIndex

      formatSupport[index] = 1

      if (baseRows[index] === 0) baseRows[index] = 3
    }
  }

  const sortedTokenIds = Uint16Array.from(
    Array.from({ length: tokenCount }, (_, tokenId) => tokenId).sort((left, right) => {
      const a = vocabulary[left] ?? ""
      const b = vocabulary[right] ?? ""

      return a < b ? -1 : a > b ? 1 : 0
    }),
  )

  let maxTokenLength = 0

  for (const token of vocabulary) maxTokenLength = Math.max(maxTokenLength, token.length)

  const deleteRows = new Map<string, number[]>()

  for (let tokenId = 0; tokenId < tokenCount; tokenId++) {
    for (const variant of deletionVariants(vocabulary[tokenId] ?? "", 2)) {
      const ids = deleteRows.get(variant)

      if (ids) ids.push(tokenId)
      else deleteRows.set(variant, [tokenId])
    }
  }

  const deleteIndex = new Map<string, Uint16Array>()

  for (const [variant, ids] of deleteRows) deleteIndex.set(variant, Uint16Array.from(ids))

  const resolveTerm = Match.type<string>().pipe(
    Match.when("icon", () => "ico"),
    Match.when(
      (term: string) => conversionVocabulary.has(term),
      (term) => term,
    ),
    Match.when(
      (term: string) => matchesTypo(term, "image"),
      () => "image",
    ),
    Match.option,
  )

  return {
    tools: entries.map(({ tool }) => tool),
    toolCount,
    tokenCount,
    vocabulary,
    tokenIds,
    titleStart,
    titleIds: Uint16Array.from(titleIds),
    baseRows,
    bodyRows,
    formatSupport,
    sortedTokenIds,
    maxTokenLength,
    deleteIndex,
    imageConvertIndex: entries.findIndex(({ tool }) => tool.id === "image-convert"),
    conversionVocabulary,
    pairIndex,
    pairSupport: Uint8Array.from(pairSupport),
    resolveTerm,
  }
}

type ScoredTool = { readonly index: number; readonly score: number }

function fillPrefixRow(index: SearchIndex, prefix: string, row: Uint8Array) {
  const { vocabulary, sortedTokenIds, baseRows, formatSupport, toolCount, imageConvertIndex } =
    index
  let low = 0
  let high = sortedTokenIds.length
  let hasTitlePrefix = false
  let imageConvertFormatPrefix = false

  while (low < high) {
    const middle = (low + high) >>> 1
    const token = vocabulary[sortedTokenIds[middle] ?? 0] ?? ""

    if (token < prefix) low = middle + 1
    else high = middle
  }

  for (let cursor = low; cursor < sortedTokenIds.length; cursor++) {
    const tokenId = sortedTokenIds[cursor] ?? 0
    const token = vocabulary[tokenId] ?? ""

    if (!token.startsWith(prefix)) break

    const base = tokenId * toolCount

    if (
      imageConvertIndex >= 0 &&
      concreteFormats.has(token) &&
      formatSupport[base + imageConvertIndex] === 1
    ) {
      imageConvertFormatPrefix = true
    }

    for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
      const points = baseRows[base + toolIndex] ?? 0

      if (points === 6) {
        row[toolIndex] = 4
        hasTitlePrefix = true
      } else if (
        (points === 5 || formatSupport[base + toolIndex] === 1) &&
        (row[toolIndex] ?? 0) < 3
      ) {
        row[toolIndex] = 3
      }
    }
  }

  if (!hasTitlePrefix && imageConvertFormatPrefix && imageConvertIndex >= 0) {
    row[imageConvertIndex] = 4
  }
}

function fillTypoRows(index: SearchIndex, term: string, titleRow: Uint8Array, bodyRow: Uint8Array) {
  const { vocabulary, deleteIndex, tokenCount, baseRows, bodyRows, toolCount, maxTokenLength } =
    index

  if (term.length > maxTokenLength + 2) return

  const limit = term.length >= 7 ? 2 : 1
  const seen = new Uint8Array(tokenCount)

  for (const variant of deletionVariants(term, limit)) {
    const ids = deleteIndex.get(variant)

    if (!ids) continue

    for (const tokenId of ids) {
      if (seen[tokenId] === 1) continue

      seen[tokenId] = 1

      if (!matchesTypo(term, vocabulary[tokenId] ?? "")) continue

      const base = tokenId * toolCount

      for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
        const points = baseRows[base + toolIndex] ?? 0

        if (points === 6 || points === 5) titleRow[toolIndex] = 1
        else if (bodyRows[base + toolIndex] === 1) bodyRow[toolIndex] = 1
      }
    }
  }
}

function rank(index: SearchIndex, terms: readonly string[], allowTypo: boolean): ToolDefinition[] {
  const {
    tools,
    toolCount,
    tokenIds,
    titleStart,
    titleIds,
    baseRows,
    formatSupport,
    imageConvertIndex,
  } = index
  const scores = new Uint32Array(toolCount)
  const rejected = new Uint8Array(toolCount)
  const prefixRow = new Uint8Array(toolCount)
  const typoTitleRow = new Uint8Array(toolCount)
  const typoBodyRow = new Uint8Array(toolCount)
  const termIds = terms.map((term) => tokenIds.get(term) ?? -1)
  const singleTerm = terms.length === 1

  for (let termIndex = 0; termIndex < terms.length; termIndex++) {
    const term = terms[termIndex] ?? ""
    const tokenId = termIds[termIndex] ?? -1
    const concrete = concreteFormats.has(term)

    if (concrete && tokenId < 0) {
      rejected.fill(1)
      break
    }

    const usePrefix = term.length >= 2
    const useTypo = allowTypo && term.length >= 4

    if (usePrefix) {
      prefixRow.fill(0)
      fillPrefixRow(index, term, prefixRow)
    }

    if (useTypo) {
      typoTitleRow.fill(0)
      typoBodyRow.fill(0)
      fillTypoRows(index, term, typoTitleRow, typoBodyRow)
    }

    const base = tokenId >= 0 ? tokenId * toolCount : -1

    for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
      if (rejected[toolIndex] === 1) continue

      if (concrete && formatSupport[base + toolIndex] !== 1) {
        rejected[toolIndex] = 1
        continue
      }

      let points = base >= 0 ? (baseRows[base + toolIndex] ?? 0) : 0

      if (singleTerm && toolIndex === imageConvertIndex && concrete && points > 0 && points < 5) {
        points = 5
      }

      if (usePrefix && points < (prefixRow[toolIndex] ?? 0)) points = prefixRow[toolIndex] ?? 0

      if (points === 0 && useTypo) {
        points = typoTitleRow[toolIndex] === 1 ? 2 : typoBodyRow[toolIndex] === 1 ? 1 : 0
      }

      if (points === 0) {
        rejected[toolIndex] = 1
        continue
      }

      scores[toolIndex] = (scores[toolIndex] ?? 0) + points
    }
  }

  const matches: ScoredTool[] = []

  for (let toolIndex = 0; toolIndex < toolCount; toolIndex++) {
    if (rejected[toolIndex] === 1) continue

    const start = titleStart[toolIndex] ?? 0
    const end = titleStart[toolIndex + 1] ?? 0

    if (end - start === terms.length) {
      let equal = true

      for (let termIndex = 0; termIndex < terms.length; termIndex++) {
        const tokenId = termIds[termIndex] ?? -1

        if (tokenId < 0 || titleIds[start + termIndex] !== tokenId) {
          equal = false
          break
        }
      }

      if (equal) scores[toolIndex] = (scores[toolIndex] ?? 0) + 6
    }

    matches.push({ index: toolIndex, score: scores[toolIndex] ?? 0 })
  }

  return matches
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ index: toolIndex }) => tools[toolIndex])
    .filter((tool): tool is ToolDefinition => tool !== undefined)
}

function search(index: SearchIndex, query: string) {
  const terms = words(query.replace(/^\s*how to\b/i, "").replace(/([a-z])2([a-z])/gi, "$1 to $2"))
    .filter((word) => !filler.has(word))
    .map((word) => aliasPrefixes.get(word) ?? word)

  if (terms.length === 0) return { matches: [], isConversion: false }

  const pair = terms.filter((word) => word !== "convert")
  const [rawFrom, separator, rawTo] = pair
  const intent = conversionIntent({ length: pair.length, from: rawFrom, separator, to: rawTo })

  if (Option.isSome(intent)) {
    const from = index.resolveTerm(intent.value.from)
    const to = index.resolveTerm(intent.value.to)

    if (Option.isNone(from) || Option.isNone(to)) return { matches: [], isConversion: true }

    const pairId = index.pairIndex.get(pairKey(from.value, to.value))

    if (pairId === undefined) return { matches: [], isConversion: true }

    const matches: ToolDefinition[] = []

    for (let toolIndex = 0; toolIndex < index.toolCount; toolIndex++) {
      if (index.pairSupport[pairId * index.toolCount + toolIndex] === 1) {
        const tool = index.tools[toolIndex]

        if (tool) matches.push(tool)
      }
    }

    return { matches, isConversion: true }
  }

  const exact = rank(index, terms, false)
  const matches = exact.length > 0 ? exact : rank(index, terms, true)

  return { matches, isConversion: false }
}

export function makeToolSearch(tools: readonly ToolDefinition[]) {
  const index = buildIndex(tools)

  return (query: string) => Effect.sync(() => search(index, query))
}
