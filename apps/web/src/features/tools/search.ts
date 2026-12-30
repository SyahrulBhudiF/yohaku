import { Effect } from "effect"

import { makeToolSearch } from "@/infrastructure/services/tool-search"
import { directory } from "./groups"
import { TOOLS } from "./registry"

const search = makeToolSearch(
  TOOLS.filter((tool) => tool.to !== "/image/batch-compress").map((tool) => {
    const entry = directory.find((item) => item.to === tool.to)

    if (!entry || entry === tool) return tool

    return {
      ...tool,
      keywords: [
        ...(tool.keywords ?? []),
        entry.title,
        entry.indonesian.title,
        ...(tool.to === "/image/compress" ? ["batch", "banyak", "multiple"] : []),
      ],
    }
  }),
)

export const searchTools = (query: string) => {
  const result = Effect.runSync(search(query))
  const term = query.trim().toLowerCase()
  const named = directory.find((tool) =>
    [tool.title, tool.indonesian.title].some((title) => title.toLowerCase() === term),
  )

  return named
    ? { ...result, matches: [named, ...result.matches.filter((tool) => tool.to !== named.to)] }
    : result
}
