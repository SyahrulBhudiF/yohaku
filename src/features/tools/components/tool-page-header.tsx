import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { useLocale } from "@/libs/stores/locale"
import { groupFor } from "../groups"
import { isIsolatedOcrPath, TOOLS } from "../registry"
import { ToolPictogram } from "./tool-pictogram"

export function ToolPageHeader({
  id,
  japanese,
  children,
}: {
  id: string
  japanese: string
  children: ReactNode
}) {
  const locale = useLocale((state) => state.locale)
  const path = TOOLS.find((tool) => tool.id === id)?.to ?? null
  const group = groupFor(path)
  const title = locale === "id" ? group?.indonesian.title : group?.title

  return (
    <>
      {group && (
        <nav
          lang={locale}
          aria-label={title}
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          <span className="text-sm font-medium text-muted-foreground">{title}</span>
          <div className="flex flex-wrap gap-1 rounded-2xl bg-surface-container p-1">
            {group.modes.map(([to, en, indonesian]) => (
              <Link
                key={to}
                to={to}
                reloadDocument={isIsolatedOcrPath(path) || isIsolatedOcrPath(to)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground outline-none hover:bg-surface-container-high focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
              >
                {locale === "id" ? indonesian : en}
              </Link>
            ))}
          </div>
        </nav>
      )}
      <header className="flex items-center justify-between gap-4 border-b border-outline-variant pb-5">
        <div className="flex min-w-0 flex-col gap-1">
          {children}
          <p lang="ja" className="mt-1 text-sm text-muted-foreground">
            {japanese}
          </p>
        </div>
        <ToolPictogram id={id} className="size-16 shrink-0 sm:size-20" />
      </header>
    </>
  )
}
