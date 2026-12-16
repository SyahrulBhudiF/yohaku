import { MAX_SOCIAL_MEDIA_CONTROL_BYTES } from "@/libs/schemas/social-media"

import { type Fetcher, fetchAllowedTarget, parseUpstreamUrl, UPSTREAM_TIMEOUT_MS } from "./upstream"

// YouTube binds googlevideo URLs to the IP that requested the player response.
// A Worker request can use a different egress IP from the request that resolved
// the video, so a stale URL answers 403. Re-resolve inside the download request
// and use the fresh URL there, where the player and media requests share the
// same outbound context.
const YOUTUBE_IOS_CLIENT = {
  name: "IOS",
  version: "20.10.4",
  nameId: 5,
  userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X)",
  context: {
    deviceMake: "Apple",
    deviceModel: "iPhone16,2",
    osName: "iPhone",
    osVersion: "18.3.2.22D82",
  },
} as const

// IOS returns adaptive streams but not the progressive itag 18. Android is the
// fallback for progressive formats.
const YOUTUBE_ANDROID_CLIENT = {
  name: "ANDROID",
  version: "20.10.38",
  nameId: 3,
  userAgent: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip",
  context: {
    androidSdkVersion: 34,
    osName: "Android",
    osVersion: "14",
  },
} as const

const YOUTUBE_PLAYER_CLIENTS = [YOUTUBE_IOS_CLIENT, YOUTUBE_ANDROID_CLIENT] as const

interface YoutubePlayerFormat {
  readonly itag?: number
  readonly url?: string
  readonly signatureCipher?: string
}

interface YoutubePlayerResponse {
  readonly streamingData?: {
    readonly formats?: ReadonlyArray<YoutubePlayerFormat>
    readonly adaptiveFormats?: ReadonlyArray<YoutubePlayerFormat>
  }
}

const fetchYoutubeFormatUrl = async (
  videoId: string,
  itag: number,
  client: (typeof YOUTUBE_PLAYER_CLIENTS)[number],
  fetcher: Fetcher,
): Promise<string | null> => {
  const endpoint = "https://www.youtube.com/youtubei/v1/player"
  const body = JSON.stringify({
    videoId,
    context: {
      client: {
        clientName: client.name,
        clientVersion: client.version,
        hl: "en",
        gl: "US",
        ...client.context,
      },
    },
    contentCheckOk: true,
    racyCheckOk: true,
  })
  const headers = new Headers({
    "content-type": "application/json",
    "user-agent": client.userAgent,
    "x-youtube-client-name": String(client.nameId),
    "x-youtube-client-version": client.version,
    origin: "https://www.youtube.com",
    referer: "https://www.youtube.com/",
  })
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS)

  try {
    const upstream = await fetchAllowedTarget(
      new URL(endpoint),
      {
        method: "POST",
        headers,
        body,
        signal: controller.signal,
      },
      fetcher,
    )

    if (!upstream) return null

    const declaredLength = Number(upstream.headers.get("content-length") ?? 0)

    if (!upstream.ok || declaredLength > MAX_SOCIAL_MEDIA_CONTROL_BYTES) {
      await upstream.body?.cancel()

      return null
    }

    const payload = (await upstream.json()) as YoutubePlayerResponse
    const formats = [
      ...(payload.streamingData?.formats ?? []),
      ...(payload.streamingData?.adaptiveFormats ?? []),
    ]
    const format = formats.find((candidate) => candidate.itag === itag)

    if (!format?.url || format.signatureCipher) return null

    const target = parseUpstreamUrl(format.url)

    return target ? target.toString() : null
  } catch {
    return null
  } finally {
    clearTimeout(timeoutId)
  }
}

export const resolveFreshYoutubeUrl = async (
  videoId: string,
  itag: number,
  fetcher: Fetcher,
): Promise<string | null> => {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId) || !Number.isInteger(itag) || itag <= 0) {
    return null
  }

  for (const client of YOUTUBE_PLAYER_CLIENTS) {
    const url = await fetchYoutubeFormatUrl(videoId, itag, client, fetcher)

    if (url) return url
  }

  return null
}
