import { Option, Schema } from "effect"

import {
  MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES,
  SocialMediaDownloadRequestSchema,
  type SocialMediaDownloadRequest,
  type SocialMediaPlatform,
} from "@/libs/schemas/social-media"

const MEDIA_HOST_SUFFIXES = [
  "youtube.com",
  "youtube-nocookie.com",
  "youtu.be",
  "youtubei.googleapis.com",
  "googlevideo.com",
  "ytimg.com",
  "instagram.com",
  "cdninstagram.com",
  "facebook.com",
  "fb.watch",
  "fbcdn.net",
  "fbsbx.com",
] as const

export const SAFE_UPSTREAM_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-type",
  "if-modified-since",
  "if-none-match",
  "if-range",
  "range",
  "referer",
  "origin",
  "sec-fetch-dest",
  "sec-fetch-mode",
  "sec-fetch-site",
  "user-agent",
  "x-asbd-id",
  "x-csrftoken",
  "x-fb-friendly-name",
  "x-fb-lsd",
  "x-goog-api-key",
  "x-requested-with",
  "x-ig-app-id",
  "x-youtube-client-name",
  "x-youtube-client-version",
])

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 4

export const UPSTREAM_TIMEOUT_MS = 30_000

const REQUEST_BODY_TIMEOUT_MS = 10_000

export const UPSTREAM_BODY_IDLE_TIMEOUT_MS = 30_000

export const MEDIA_RANGE_CHUNK_BYTES = 8 * 1024 * 1024

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>

export const isAllowedHost = (host: string) =>
  MEDIA_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))

export const parseUpstreamUrl = (value: string | null) => {
  if (value === null || value.length > 8_192) return null

  try {
    const url = new URL(value)

    if (
      url.protocol !== "https:" ||
      url.username !== "" ||
      url.password !== "" ||
      (url.port !== "" && url.port !== "443") ||
      !isAllowedHost(url.hostname.toLowerCase())
    ) {
      return null
    }

    return url
  } catch {
    return null
  }
}

export const isPlatformUrl = (value: string) => {
  const url = parseUpstreamUrl(value)

  if (!url) return false

  return isAllowedHost(url.hostname.toLowerCase())
}

export const inferPlatform = (target: URL): SocialMediaPlatform => {
  const host = target.hostname.toLowerCase()

  if (host.includes("facebook") || host === "fb.watch" || host.includes("fbcdn")) return "facebook"
  if (host.includes("instagram") || host.includes("cdninstagram") || host.includes("fbsbx"))
    return "instagram"

  return "youtube"
}

const PLATFORM_ORIGINS: Record<SocialMediaPlatform, string> = {
  youtube: "https://www.youtube.com",
  instagram: "https://www.instagram.com",
  facebook: "https://www.facebook.com",
}

const platformOrigin = (platform: SocialMediaPlatform) => PLATFORM_ORIGINS[platform]

export const requestHeaders = (source: Headers, platform?: SocialMediaPlatform) => {
  const headers = new Headers()

  for (const [name, value] of source) {
    if (SAFE_UPSTREAM_HEADERS.has(name.toLowerCase())) headers.set(name, value)
  }

  const referer = platform ? `${platformOrigin(platform)}/` : null
  const origin = platform ? platformOrigin(platform) : null

  if (referer) headers.set("referer", referer)
  if (origin) headers.set("origin", origin)

  return headers
}

export const fetchAllowedTarget = async (
  target: URL,
  init: RequestInit,
  fetcher: Fetcher,
): Promise<Response | null> => {
  let currentUrl = target
  let currentInit = { ...init, redirect: "manual" as const }

  for (let count = 0; count <= MAX_REDIRECTS; count += 1) {
    const upstream = await fetcher(currentUrl.toString(), currentInit)

    if (!REDIRECT_STATUSES.has(upstream.status)) return upstream

    const location = upstream.headers.get("location")

    if (!location || count === MAX_REDIRECTS) {
      await upstream.body?.cancel()

      return null
    }

    let redirectedUrl: string

    try {
      redirectedUrl = new URL(location, currentUrl).toString()
    } catch {
      await upstream.body?.cancel()

      return null
    }

    const nextUrl = parseUpstreamUrl(redirectedUrl)

    if (!nextUrl) {
      await upstream.body?.cancel()

      return null
    }

    if (
      upstream.status === 303 ||
      ((upstream.status === 301 || upstream.status === 302) && currentInit.method === "POST")
    ) {
      const nextInit = { ...currentInit, method: "GET" }

      delete nextInit.body

      const nextHeaders = new Headers(nextInit.headers)

      nextHeaders.delete("content-type")

      nextInit.headers = nextHeaders
      currentInit = nextInit
    }

    await upstream.body?.cancel()
    currentUrl = nextUrl
  }

  return null
}

export const bodyWithLimit = (body: ReadableStream<Uint8Array> | null, maxBytes: number) => {
  if (body === null) return null

  const reader = body.getReader()
  let receivedBytes = 0
  let finished = false
  let idleTimer: ReturnType<typeof setTimeout> | null = null

  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
  }

  const fail = (controller: ReadableStreamDefaultController<Uint8Array>, message: string) => {
    if (finished) return

    finished = true
    clearIdleTimer()
    void reader.cancel().catch(() => undefined)
    controller.error(new DOMException(message, "TimeoutError"))
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (finished) return

      idleTimer = setTimeout(
        () => fail(controller, "The upstream media stopped responding."),
        UPSTREAM_BODY_IDLE_TIMEOUT_MS,
      )

      try {
        const chunk = await reader.read()

        clearIdleTimer()

        if (finished) return

        if (chunk.done) {
          finished = true
          controller.close()

          return
        }

        receivedBytes += chunk.value.byteLength

        if (receivedBytes > maxBytes) {
          finished = true
          await reader.cancel()
          controller.error(
            new DOMException(
              "The upstream media exceeded the download size limit.",
              "QuotaExceededError",
            ),
          )

          return
        }

        controller.enqueue(chunk.value)
      } catch (cause) {
        if (finished) return

        finished = true
        clearIdleTimer()
        controller.error(cause)
      }
    },
    cancel(reason) {
      finished = true
      clearIdleTimer()

      return reader.cancel(reason)
    },
  })
}

export const readRequestBody = async (request: Request, maxBytes: number) => {
  const body = request.body

  if (!body) return new Uint8Array()

  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  let timedOut = false
  const timeoutId = setTimeout(() => {
    timedOut = true
    void reader.cancel().catch(() => undefined)
  }, REQUEST_BODY_TIMEOUT_MS)

  try {
    while (true) {
      const { value, done } = await reader.read()

      if (timedOut) return null

      if (done) break

      received += value.byteLength

      if (received > maxBytes) {
        await reader.cancel()

        return null
      }

      chunks.push(value)
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }

  if (timedOut) return null

  const result = new Uint8Array(received)
  let offset = 0

  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }

  return result
}

export const readDownloadRequest = async (
  request: Request,
): Promise<SocialMediaDownloadRequest | null> => {
  const contentLength = Number(request.headers.get("content-length") ?? 0)

  if (contentLength > MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES) return null

  try {
    const bytes = await readRequestBody(request, MAX_SOCIAL_MEDIA_CONTROL_REQUEST_BYTES)

    if (!bytes) return null

    const body: unknown = JSON.parse(new TextDecoder().decode(bytes))
    const decoded = Schema.decodeUnknownOption(SocialMediaDownloadRequestSchema)(body)

    return Option.isSome(decoded) ? decoded.value : null
  } catch {
    return null
  }
}

export const safeFileName = (value: string) => {
  const clean = Array.from(value, (character) => {
    const codePoint = character.codePointAt(0) ?? 0
    const isControl = codePoint < 32 || (codePoint >= 127 && codePoint <= 159)
    const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff

    return isControl || isSurrogate || /["\\/<>:|?*]/.test(character) ? "-" : character
  })
    .join("")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 150)

  return clean || "video.mp4"
}

export const contentDisposition = (fileName: string) => {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_")
  const encoded = encodeURIComponent(fileName)

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

export const parseContentRangeTotal = (value: string | null) => {
  const match = value?.match(/^bytes \d+-\d+\/(\d+)$/)

  return match?.[1] ? Number(match[1]) : null
}

/**
 * Ask YouTube for a fresh direct URL for one format. The returned URL is bound
 * to the egress IP of this request, so the media fetch must happen in the same
 * request. The browser resolver remains the source of truth for metadata.
 */
