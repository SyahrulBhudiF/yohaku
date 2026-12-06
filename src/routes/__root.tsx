import type { QueryClient } from "@tanstack/react-query"
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router"
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools"
import { TanStackDevtools } from "@tanstack/react-devtools"
import { ArrowLeftIcon, LanguagesIcon } from "lucide-react"

import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { ToolGuide } from "@/features/tools/components/tool-guide"
import { isIsolatedOcrPath } from "@/features/tools/registry"
import { pageSeo } from "@/features/tools/seo"
import { useLocale } from "@/libs/stores/locale"
import appCss from "../styles.css?url"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => {
    const match = matches.at(-1)
    const seo = pageSeo(
      match?._notFound || match?.status === "notFound" ? "" : (match?.pathname ?? "/"),
    )

    return {
      meta: [
        {
          charSet: "utf-8",
        },
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        },
        {
          title: seo.title,
        },
        { name: "description", content: seo.description },
        { name: "robots", content: seo.indexable ? "index, follow" : "noindex, follow" },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Yohaku" },
        { property: "og:title", content: seo.title },
        { property: "og:description", content: seo.description },
        { property: "og:url", content: seo.url },
        { property: "og:image", content: seo.image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: seo.title },
        { name: "twitter:description", content: seo.description },
        { name: "twitter:image", content: seo.image },
      ],
      links: [
        ...(seo.indexable ? [{ rel: "canonical", href: seo.url }] : []),
        {
          rel: "stylesheet",
          href: appCss,
        },
        {
          rel: "icon",
          type: "image/png",
          href: "/yohaku-icon.png",
          sizes: "512x512",
        },
        {
          rel: "shortcut icon",
          href: "/yohaku-icon.png",
          type: "image/png",
        },
      ],
    }
  },
  notFoundComponent: () => (
    <div className="container mx-auto p-4 pt-16">
      <h1>404</h1>
      <p>The requested page could not be found.</p>
    </div>
  ),
  component: AppShell,
  shellComponent: RootDocument,
})

function AppShell() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { locale, setLocale } = useLocale()
  const id = locale === "id"
  const leaveIsolatedDocument = isIsolatedOcrPath(pathname)

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >
        {id ? "Lewati ke konten" : "Skip to content"}
      </a>
      <header className="mx-auto flex h-16 w-[calc(100%-3rem)] max-w-5xl shrink-0 items-center border-b border-outline-variant bg-surface">
        <Link
          to="/"
          reloadDocument={leaveIsolatedDocument}
          className="flex shrink-0 items-center gap-2 text-xl font-medium tracking-tight"
        >
          <img src="/yohaku-icon.png" alt="" className="size-8 dark:invert" />
          Yohaku{" "}
          <span lang="ja" className="hidden text-sm font-normal text-muted-foreground sm:inline">
            余白
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          {pathname !== "/" && (
            <Button
              variant="ghost"
              size="sm"
              className="px-2 sm:px-4"
              render={<Link to="/" reloadDocument={leaveIsolatedDocument} />}
              nativeButton={false}
            >
              <ArrowLeftIcon aria-hidden="true" /> {id ? "Semua alat" : "All tools"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="px-2 sm:px-4"
            lang={id ? "en" : "id"}
            aria-label={id ? "Switch to English" : "Ganti ke Bahasa Indonesia"}
            onClick={() => setLocale(id ? "en" : "id")}
          >
            <LanguagesIcon aria-hidden="true" /> {id ? "EN" : "ID"}
          </Button>
          <ThemeToggle />
        </div>
      </header>
      <main id="main-content" tabIndex={-1} lang="en" className="flex-1 px-6 pt-4 pb-16">
        <Outlet />
        <ToolGuide pathname={pathname} />
      </main>
      <footer className="mx-auto flex w-[calc(100%-3rem)] max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-outline-variant py-5 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-2 font-medium text-foreground">
            <img src="/yohaku-icon.png" alt="" width={20} height={20} className="dark:invert" />
            Yohaku{" "}
            <span lang="ja" className="font-normal text-muted-foreground">
              余白
            </span>
          </span>
          <span>{id ? "Ruang kecil untuk hal berguna." : "A little space for useful things."}</span>
        </div>
        <a href="https://github.com/SyahrulBhudiF/yohaku" className="underline underline-offset-4">
          GitHub
        </a>
      </footer>
    </div>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const locale = useLocale((state) => state.locale)

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
  var stored = localStorage.getItem("yohaku-theme");
  var theme = stored;
  var chosen = false;

  if (stored === "light" || stored === "dark") {
    chosen = true;
  } else if (stored) {
    try {
      var parsed = JSON.parse(stored);
      if (parsed && parsed.state) {
        theme = parsed.state.theme;
        chosen = parsed.state.chosen === true;
      }
    } catch (e) {}
  }

  if (!chosen) {
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  document.documentElement.dataset.theme = theme === "light" || theme === "dark" ? theme : "light";
} catch (e) {
  document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}`,
          }}
        />
        <HeadContent />
      </head>
      <body>
        {children}
        <TanStackDevtools
          config={{
            position: "bottom-right",
          }}
          plugins={[
            {
              name: "Tanstack Router",
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}
