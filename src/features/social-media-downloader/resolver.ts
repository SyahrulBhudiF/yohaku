import { Effect } from "effect"

import { SocialMediaDownloaderError } from "@/infrastructure/errors/social-media"
import type { SocialMediaPlatform } from "@/libs/schemas/social-media"

import {
  decodeSocialMediaInfo,
  parseSocialMediaUrl,
  selectAudioSource,
  selectMergedVideo,
  selectProgressiveVideo,
} from "./validation"

type ResolverWorkerResponse =
  | { readonly id: number; readonly type: "result"; readonly info: unknown }
  | { readonly id: number; readonly type: "error"; readonly message: string }

interface PendingResolve {
  readonly resolve: (info: unknown) => void
  readonly reject: (message: string) => void
}

const pendingResolvers = new Map<number, PendingResolve>()
let resolverWorker: Worker | null = null
let nextRequestId = 1

const failPendingResolvers = () => {
  for (const request of pendingResolvers.values()) {
    request.reject("worker")
  }

  pendingResolvers.clear()
  resolverWorker = null
}

const getResolverWorker = () => {
  if (resolverWorker) return resolverWorker

  const worker = new Worker(new URL("./resolver-worker.ts", import.meta.url), { type: "module" })

  worker.onmessage = ({ data }: MessageEvent<ResolverWorkerResponse>) => {
    const request = pendingResolvers.get(data.id)

    if (!request) return

    pendingResolvers.delete(data.id)

    if (data.type === "result") {
      request.resolve(data.info)
    } else {
      request.reject(data.message)
    }
  }

  worker.onerror = failPendingResolvers
  worker.onmessageerror = failPendingResolvers
  resolverWorker = worker

  return worker
}

const resolveInWorker = (url: string) =>
  new Promise<unknown>((resolve, reject) => {
    const id = nextRequestId++

    pendingResolvers.set(id, { resolve, reject })
    getResolverWorker().postMessage({ id, url })
  })

const shouldRetryResolve = (cause: unknown) => {
  const detail = typeof cause === "string" ? cause : ""

  if (
    /bot-check|http 403|http 429|timed out|timeout|network|failed to fetch|request failed|worker/i.test(
      detail,
    )
  ) {
    return true
  }

  return !/unsupported url|no extractor|only individual video|not a public video|age-restricted|geo-blocked|private|gone|not found|image-only|no video|no playable formats|formatnotfound|does not expose|unavailable|rate limit|try again later|login wall/i.test(
    detail,
  )
}

// Each attempt is a new Worker request, so a transient YouTube bot check can
// land on a different egress IP and succeed without asking the user to retry.
const resolveWithRetry = async (url: string) => {
  let last: unknown = "worker"

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await resolveInWorker(url)
    } catch (cause) {
      last = cause

      if (attempt === 2 || !shouldRetryResolve(cause)) throw cause

      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
    }
  }

  throw last
}

const PLATFORM_NAMES: Record<SocialMediaPlatform, string> = {
  youtube: "YouTube",
  instagram: "Instagram",
  facebook: "Facebook",
}

const mapResolveFailure = (cause: unknown, platform: SocialMediaPlatform) => {
  const detail = typeof cause === "string" ? cause : ""
  const platformName = PLATFORM_NAMES[platform]

  if (/bot-check/i.test(detail)) {
    return new SocialMediaDownloaderError({
      message: `${platformName} is asking for a bot check, so this link cannot be resolved right now. Try again later.`,
    })
  }

  if (/rate limit|please wait|try again later/i.test(detail)) {
    return new SocialMediaDownloaderError({
      message: `${platformName} is rate limiting this request. Try again later.`,
    })
  }

  if (/instagram rejected|facebook rejected|login wall|http 403|http 401|http 429/i.test(detail)) {
    return new SocialMediaDownloaderError({
      message: `${platformName} blocked this request. Only public posts work, and access can change without notice.`,
    })
  }

  if (/unsupported url|no extractor|only individual video|not a public video/i.test(detail)) {
    return new SocialMediaDownloaderError({
      message:
        "Paste a direct YouTube video, YouTube Short, Instagram Reel, or Facebook video link.",
    })
  }

  if (/age-restricted|geo-blocked|private|gone|not found|unavailable/i.test(detail)) {
    return new SocialMediaDownloaderError({
      message: "This video is private, restricted, or no longer available publicly.",
    })
  }

  if (
    /image-only|no video|no playable formats|formatnotfound|does not expose a downloadable video/i.test(
      detail,
    )
  ) {
    return new SocialMediaDownloaderError({
      message: "This post does not contain a downloadable video.",
    })
  }

  return new SocialMediaDownloaderError({
    message: "Could not read this public video. The platform may be temporarily blocking requests.",
  })
}

export const resolveSocialMedia = Effect.fn("SocialMedia.resolve")(function* (input: string) {
  const parsed = parseSocialMediaUrl(input)

  if (!parsed.ok) {
    return yield* new SocialMediaDownloaderError({ message: parsed.message })
  }

  const raw = yield* Effect.tryPromise({
    try: () => resolveWithRetry(parsed.url),
    catch: (cause) => mapResolveFailure(cause, parsed.platform),
  })
  const info = decodeSocialMediaInfo(raw)

  if (!info || info.is_live) {
    return yield* new SocialMediaDownloaderError({
      message: "This link did not return a downloadable on-demand video.",
    })
  }

  const videoFormat = selectProgressiveVideo(info)
  const audioFormat = selectAudioSource(info)
  const mergedVideo = videoFormat ? null : selectMergedVideo(info)

  if (!videoFormat && !mergedVideo && !audioFormat) {
    return yield* new SocialMediaDownloaderError({
      message: "No public video or audio stream was available for this link.",
    })
  }

  const videoId = parsed.platform === "youtube" ? new URL(parsed.url).searchParams.get("v") : null

  return {
    info,
    platform: parsed.platform,
    videoId,
    videoFormat,
    audioFormat,
    mergedVideo,
  }
})
