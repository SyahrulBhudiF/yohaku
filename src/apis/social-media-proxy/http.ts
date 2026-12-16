export const mediaProxyResponse = (message: string, status: number) =>
  new Response(message, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  })

export const isSameOriginRequest = (request: Request) => {
  const requestUrl = new URL(request.url)
  const origin = request.headers.get("origin")
  const fetchSite = request.headers.get("sec-fetch-site")

  return (
    (origin === null || origin === requestUrl.origin) &&
    (fetchSite === null || fetchSite === "same-origin" || fetchSite === "none")
  )
}
