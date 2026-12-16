import {
  MAX_SOCIAL_MEDIA_CONTROL_BYTES,
  MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES,
  type SocialMediaPlatform,
} from "@/libs/schemas/social-media"

import { proxyDownload } from "./social-media-proxy/download"
import { isSameOriginRequest, mediaProxyResponse } from "./social-media-proxy/http"
import {
  type Fetcher,
  bodyWithLimit,
  fetchAllowedTarget,
  inferPlatform,
  isAllowedHost,
  isPlatformUrl,
  parseUpstreamUrl,
  readDownloadRequest,
  readRequestBody,
  requestHeaders,
  SAFE_UPSTREAM_HEADERS,
  UPSTREAM_TIMEOUT_MS,
} from "./social-media-proxy/upstream"

export { isSameOriginRequest, mediaProxyResponse }

type ProxyKind = "control" | "download"

const proxy = async (
  request: Request,
  target: URL,
  kind: ProxyKind,
  fetcher: Fetcher,
  platform?: SocialMediaPlatform,
  fileName?: string,
  suppliedHeaders?: Headers,
  videoId?: string,
  itag?: number,
) => {
  if (kind === "download") {
    return proxyDownload(
      request,
      target,
      fetcher,
      platform,
      fileName,
      suppliedHeaders,
      videoId,
      itag,
    )
  }

  const requestContentLength = Number(request.headers.get("content-length") ?? 0)

  if (requestContentLength > MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES) {
    return mediaProxyResponse("The platform request was too large.", 413)
  }

  if (requestContentLength > 0 && request.method !== "POST") {
    return mediaProxyResponse("The platform request is invalid.", 400)
  }

  const upstreamMethod = request.method
  const body =
    upstreamMethod === "POST"
      ? await readRequestBody(request, MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES)
      : undefined

  if (body === null) return mediaProxyResponse("The platform request was too large.", 413)
  const headers = requestHeaders(request.headers, platform ?? inferPlatform(target))
  let upstream: Response | null
  const headerTimeout = new AbortController()
  const timeoutId = setTimeout(() => headerTimeout.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    upstream = await fetchAllowedTarget(
      target,
      {
        method: upstreamMethod,
        headers,
        ...(body === undefined ? {} : { body }),
        signal: AbortSignal.any([request.signal, headerTimeout.signal]),
      },
      fetcher,
    )
  } catch (cause) {
    if (headerTimeout.signal.aborted) {
      return mediaProxyResponse("The platform request timed out. Try again.", 504)
    }

    // eslint-disable-next-line no-console -- Workers Logs capture upstream failures.
    console.error("media proxy upstream request failed", cause)

    return mediaProxyResponse("The platform request could not be completed.", 502)
  } finally {
    // Only the response headers are bounded; the body may stream for longer.
    clearTimeout(timeoutId)
  }

  if (!upstream)
    return mediaProxyResponse("The platform redirect was blocked or exceeded the limit.", 502)

  const limit = MAX_SOCIAL_MEDIA_CONTROL_BYTES
  const declaredLength = Number(upstream.headers.get("content-length") ?? 0)
  const contentRange = upstream.headers.get("content-range")
  const totalFromRange = contentRange?.match(/\/(\d+)$/)?.[1]
  const totalBytes = Number(totalFromRange ?? declaredLength)

  if (totalBytes > limit) {
    await upstream.body?.cancel()

    return mediaProxyResponse("The platform response was larger than the supported limit.", 413)
  }

  const responseHeaders = new Headers({
    "Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Yohaku-Final-Url": upstream.url || target.toString(),
  })

  const etag = upstream.headers.get("etag")

  if (etag) responseHeaders.set("etag", etag)

  // The resolver reads bytes and never inspects the type. Serving upstream
  // HTML under this origin would render third-party scripts here.
  responseHeaders.set("Content-Type", "text/plain; charset=utf-8")
  responseHeaders.set("Content-Disposition", "attachment")
  responseHeaders.set("Content-Security-Policy", "sandbox")

  return new Response(bodyWithLimit(upstream.body, limit), {
    status: upstream.status,
    headers: responseHeaders,
  })
}

export const handleMediaResolveProxy = async (request: Request, fetcher: Fetcher = fetch) => {
  if (!isSameOriginRequest(request))
    return mediaProxyResponse("This proxy only accepts same-origin requests.", 403)

  if (request.method !== "GET" && request.method !== "POST") {
    return mediaProxyResponse("This request method is not supported.", 405)
  }

  const target = parseUpstreamUrl(new URL(request.url).searchParams.get("url"))

  if (!target || !isPlatformUrl(target.toString())) {
    return mediaProxyResponse(
      "Only public YouTube, Instagram, and Facebook URLs are supported.",
      400,
    )
  }

  return proxy(request, target, "control", fetcher)
}

export const handleMediaDownloadProxy = async (request: Request, fetcher: Fetcher = fetch) => {
  if (!isSameOriginRequest(request))
    return mediaProxyResponse("This proxy only accepts same-origin requests.", 403)
  if (request.method !== "POST")
    return mediaProxyResponse("This request method is not supported.", 405)

  const download = await readDownloadRequest(request)

  if (!download) return mediaProxyResponse("The download request is invalid.", 400)

  const target = parseUpstreamUrl(download.url)

  if (!target || !isAllowedHost(target.hostname.toLowerCase())) {
    return mediaProxyResponse("The selected media URL is not supported.", 400)
  }

  const formatHeaders = new Headers()

  try {
    for (const { name, value } of download.headers) {
      if (SAFE_UPSTREAM_HEADERS.has(name.toLowerCase())) formatHeaders.set(name, value)
    }
  } catch {
    return mediaProxyResponse("The download request contains an invalid header.", 400)
  }

  return proxy(
    request,
    target,
    "download",
    fetcher,
    download.platform,
    download.fileName,
    formatHeaders,
    download.videoId,
    download.itag,
  )
}
