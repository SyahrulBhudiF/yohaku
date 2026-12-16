import {
  MAX_SOCIAL_MEDIA_DOWNLOAD_BYTES,
  type SocialMediaPlatform,
} from "@/libs/schemas/social-media"

import { mediaProxyResponse } from "./http"
import {
  type Fetcher,
  bodyWithLimit,
  contentDisposition,
  fetchAllowedTarget,
  MEDIA_RANGE_CHUNK_BYTES,
  parseContentRangeTotal,
  parseUpstreamUrl,
  requestHeaders,
  safeFileName,
  UPSTREAM_BODY_IDLE_TIMEOUT_MS,
  UPSTREAM_TIMEOUT_MS,
} from "./upstream"
import { resolveFreshYoutubeUrl } from "./youtube"

const fetchDownloadRange = async (
  target: URL,
  headers: Headers,
  fetcher: Fetcher,
  signal: AbortSignal,
  start = 0,
  end = MEDIA_RANGE_CHUNK_BYTES - 1,
) => {
  const rangeHeaders = new Headers(headers)

  rangeHeaders.set("range", `bytes=${start}-${end}`)

  const headerTimeout = new AbortController()
  const timeoutId = setTimeout(() => headerTimeout.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    return await fetchAllowedTarget(
      target,
      {
        method: "GET",
        headers: rangeHeaders,
        signal: AbortSignal.any([signal, headerTimeout.signal]),
      },
      fetcher,
    )
  } catch (cause) {
    if (headerTimeout.signal.aborted) return null

    // eslint-disable-next-line no-console -- Workers Logs capture upstream failures.
    console.error("media proxy download request failed", cause)

    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Stream a complete media file as bounded ranges. googlevideo rejects a full
 * GET (and an open-ended range) with 403 for these URLs, while a bounded range
 * is served. The first bounded range is already open when this stream starts.
 */
const rangedMediaBody = (
  url: string,
  headers: Headers,
  fetcher: Fetcher,
  total: number,
  initialReader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal,
) => {
  let finished = false
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = initialReader
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let offset = 0
  let received = 0

  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
  }

  const fail = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    message: string,
    name = "NetworkError",
  ) => {
    if (finished) return

    finished = true
    clearIdleTimer()
    const current = reader

    reader = null
    void current?.cancel().catch(() => undefined)
    controller.error(new DOMException(message, name))
  }

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (finished) return

      try {
        while (!finished) {
          if (offset >= total) {
            finished = true
            clearIdleTimer()
            controller.close()

            return
          }

          if (!reader) {
            const end = Math.min(offset + MEDIA_RANGE_CHUNK_BYTES - 1, total - 1)
            const upstream = await fetchDownloadRange(
              new URL(url),
              headers,
              fetcher,
              signal,
              offset,
              end,
            )

            if (!upstream) {
              fail(controller, "The platform redirect was blocked.")

              return
            }

            if (upstream.status !== 206) {
              await upstream.body?.cancel()
              fail(controller, `The platform returned ${upstream.status} for this media.`)

              return
            }

            reader = upstream.body?.getReader() ?? null

            if (!reader) {
              fail(controller, "The platform did not return a media stream.")

              return
            }
          }

          const current = reader

          idleTimer = setTimeout(() => {
            if (finished) return

            finished = true
            clearIdleTimer()
            void current?.cancel().catch(() => undefined)
            controller.error(
              new DOMException("The upstream media stopped responding.", "TimeoutError"),
            )
          }, UPSTREAM_BODY_IDLE_TIMEOUT_MS)

          const chunk = await current.read()

          clearIdleTimer()

          if (finished) return

          if (chunk.done) {
            reader = null

            continue
          }

          received += chunk.value.byteLength

          if (received > total) {
            fail(controller, "The upstream media exceeded its declared size.")

            return
          }

          offset += chunk.value.byteLength
          controller.enqueue(chunk.value)

          return
        }
      } catch (cause) {
        fail(controller, cause instanceof Error ? cause.message : "The media download failed.")
      }
    },
    cancel(reason) {
      finished = true
      clearIdleTimer()
      const current = reader

      reader = null
      void current?.cancel(reason).catch(() => undefined)
    },
  })
}

export const proxyDownload = async (
  request: Request,
  target: URL,
  fetcher: Fetcher,
  platform: SocialMediaPlatform | undefined,
  fileName: string | undefined,
  suppliedHeaders: Headers | undefined,
  videoId: string | undefined,
  itag: number | undefined,
) => {
  const headers = requestHeaders(suppliedHeaders ?? new Headers(), platform)
  let currentTarget = target
  let upstream = await fetchDownloadRange(currentTarget, headers, fetcher, request.signal)

  if (!upstream) return mediaProxyResponse("The platform request could not be completed.", 502)

  if ((upstream.status === 403 || upstream.status === 404) && videoId && itag !== undefined) {
    await upstream.body?.cancel()

    // Each player request mints a URL for this request's egress IP. If the
    // first retry still gets a different IP, try one more time.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const freshUrl = await resolveFreshYoutubeUrl(videoId, itag, fetcher)
      const freshTarget = freshUrl ? parseUpstreamUrl(freshUrl) : null

      if (!freshTarget) break

      currentTarget = freshTarget
      upstream = await fetchDownloadRange(currentTarget, headers, fetcher, request.signal)

      if (!upstream || upstream.ok) break

      await upstream.body?.cancel()
    }
  }

  if (!upstream) return mediaProxyResponse("The platform request could not be completed.", 502)

  if (!upstream.ok) {
    await upstream.body?.cancel()

    return mediaProxyResponse(
      upstream.status === 403 || upstream.status === 404
        ? "The platform denied this media download."
        : "The platform could not provide this media right now.",
      upstream.status === 403 || upstream.status === 404 ? upstream.status : 502,
    )
  }

  const finalUrl = upstream.url || currentTarget.toString()
  const contentType = upstream.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()
  const safeContentType =
    contentType?.startsWith("video/") ||
    contentType?.startsWith("audio/") ||
    contentType === "application/octet-stream" ||
    contentType === "binary/octet-stream"
      ? contentType
      : "application/octet-stream"
  const responseHeaders = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    "Content-Disposition": contentDisposition(safeFileName(fileName ?? "video.mp4")),
    "Content-Type": safeContentType,
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Yohaku-Final-Url": finalUrl,
  })

  if (upstream.status === 200) {
    const totalBytes = Number(upstream.headers.get("content-length") ?? 0)

    if (totalBytes > MAX_SOCIAL_MEDIA_DOWNLOAD_BYTES) {
      await upstream.body?.cancel()

      return mediaProxyResponse("This video is larger than the supported download limit.", 413)
    }

    if (totalBytes > 0) responseHeaders.set("content-length", String(totalBytes))

    return new Response(bodyWithLimit(upstream.body, MAX_SOCIAL_MEDIA_DOWNLOAD_BYTES), {
      status: 200,
      headers: responseHeaders,
    })
  }

  if (upstream.status !== 206) {
    await upstream.body?.cancel()

    return mediaProxyResponse("The platform did not return a media stream.", 502)
  }

  const total = parseContentRangeTotal(upstream.headers.get("content-range"))

  if (total === null) {
    await upstream.body?.cancel()

    return mediaProxyResponse("The platform did not return a complete media stream.", 502)
  }

  if (total > MAX_SOCIAL_MEDIA_DOWNLOAD_BYTES) {
    await upstream.body?.cancel()

    return mediaProxyResponse("This video is larger than the supported download limit.", 413)
  }

  const initialReader = upstream.body?.getReader() ?? null

  if (!initialReader) return mediaProxyResponse("The platform did not return a media stream.", 502)

  responseHeaders.set("content-length", String(total))

  return new Response(
    rangedMediaBody(finalUrl, headers, fetcher, total, initialReader, request.signal),
    { status: 200, headers: responseHeaders },
  )
}
