import { Autocomplete } from "@base-ui/react/autocomplete"
import { useNavigate } from "@tanstack/react-router"
import { ArrowUpRightIcon, SearchIcon } from "lucide-react"
import { useState } from "react"

import { Input } from "@/components/ui/input"
import { useLocale } from "@/libs/stores/locale"
import { isIsolatedOcrPath, TOOLS, type ToolDefinition } from "../registry"
import { searchTools } from "../search"

export function ToolSearch() {
  const navigate = useNavigate()
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const { matches, isConversion } = searchTools(query)
  const suggestions = matches.slice(0, 8)

  return (
    <Autocomplete.Root
      items={TOOLS}
      filteredItems={suggestions}
      value={query}
      open={open && query.trim() !== ""}
      onOpenChange={setOpen}
      onValueChange={(value, { reason }) => {
        setQuery(value)
        if (reason === "input-change") setOpen(value.trim() !== "")
      }}
      itemToStringValue={(tool) => tool.title}
      openOnInputClick={query.trim() !== ""}
      autoHighlight="always"
    >
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Autocomplete.Input
          render={<Input className="rounded-md bg-surface-container-low pl-12" />}
          lang={locale}
          aria-label={id ? "Cari alat" : "Search tools"}
          placeholder={id ? "Cari alat, misalnya PDF ke JPG" : "Search tools, e.g. PDF to JPG"}
        />
      </div>
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={8} className="z-50 w-(--anchor-width)">
          <Autocomplete.Popup className="max-h-[min(26rem,var(--available-height))] overflow-y-auto rounded-md border border-outline-variant bg-popover p-1.5 text-popover-foreground shadow-md">
            <Autocomplete.Empty
              lang={locale}
              className="px-3 py-2 text-sm text-muted-foreground empty:hidden"
            >
              {isConversion
                ? id
                  ? "Tidak ada konversi untuk arah itu. Coba cari satu format saja."
                  : "No tool converts in that direction. Try searching for one format instead."
                : id
                  ? "Tidak ada alat yang cocok. Coba cari format atau tindakan, misalnya HEIC atau kompres."
                  : "No matching tools. Try a format or action, like HEIC or compress."}
            </Autocomplete.Empty>
            <Autocomplete.List>
              {(tool: ToolDefinition) => (
                <Autocomplete.Item
                  key={tool.id}
                  lang={locale}
                  value={tool}
                  onClick={() => {
                    if (!tool.to) return

                    setQuery("")
                    void navigate({ to: tool.to, reloadDocument: isIsolatedOcrPath(tool.to) })
                  }}
                  className="flex cursor-pointer items-center gap-3 rounded-sm px-3 py-2.5 outline-none data-highlighted:bg-surface-container-high"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {id ? tool.indonesian.title : tool.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {id ? tool.indonesian.description : tool.description}
                    </span>
                  </span>
                  <ArrowUpRightIcon
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
