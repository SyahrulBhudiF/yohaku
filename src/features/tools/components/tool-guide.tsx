import { Link } from "@tanstack/react-router"

import { useLocale } from "@/libs/stores/locale"
import { isIsolatedOcrPath, TOOLS } from "../registry"
import { toolSearchContent } from "../search-content"

export function ToolGuide({ pathname }: { pathname: string }) {
  const locale = useLocale((state) => state.locale)
  const id = locale === "id"
  const path = TOOLS.find((tool) => tool.to === pathname)?.to

  if (!path) return null

  const { guide, guideId, related } = toolSearchContent(path)
  const heading = id ? "Cara kerja" : "How it works"
  const relatedLabel = id ? "Alat terkait" : "Related tools"

  return (
    <section
      lang={locale}
      aria-label={heading}
      className="mx-auto mt-10 w-full max-w-3xl border-t border-outline-variant pt-6"
    >
      <h2 className="text-xl font-medium tracking-tight">{heading}</h2>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
        {id ? guideId : guide}
      </p>
      <nav
        aria-label={relatedLabel}
        className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-2 text-sm"
      >
        <span className="font-medium">{relatedLabel}</span>
        {TOOLS.map(({ to, title, indonesian }) =>
          to && related.includes(to) ? (
            <Link
              key={to}
              to={to}
              reloadDocument={isIsolatedOcrPath(path) || isIsolatedOcrPath(to)}
              className="text-primary underline underline-offset-4"
            >
              {id ? indonesian.title : title}
            </Link>
          ) : null,
        )}
      </nav>
    </section>
  )
}
