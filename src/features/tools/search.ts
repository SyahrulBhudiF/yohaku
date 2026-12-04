import { Effect } from "effect"

import { makeToolSearch } from "@/infrastructure/services/tool-search"
import { TOOLS } from "./registry"

const search = makeToolSearch(TOOLS)

export const searchTools = (query: string) => Effect.runSync(search(query))
