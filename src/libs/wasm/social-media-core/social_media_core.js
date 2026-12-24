/* @ts-self-types="./social_media_core.d.ts" */

const FACEBOOK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

const INSTAGRAM_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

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
}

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
}

const YOUTUBE_PLAYER_CLIENTS = [YOUTUBE_IOS_CLIENT, YOUTUBE_ANDROID_CLIENT]

let wasm = null
let initPromise
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function finalize(instance) {
  wasm = instance.exports
  if (typeof wasm.__wasm_call_ctors === "function") wasm.__wasm_call_ctors()
  return wasm
}

export function initSync(module) {
  if (wasm !== null) return wasm
  if (module !== undefined && Object.getPrototypeOf(module) === Object.prototype) {
    ({ module } = module)
  }
  const bytes = module instanceof WebAssembly.Module ? module : new WebAssembly.Module(module)
  return finalize(new WebAssembly.Instance(bytes, {}))
}

export default async function init(module_or_path) {
  if (wasm !== null) return wasm
  if (initPromise === undefined) {
    initPromise = initOnce(module_or_path).catch((cause) => {
      initPromise = undefined
      throw cause
    })
  }
  return initPromise
}

async function initOnce(module_or_path) {
  if (
    module_or_path !== undefined &&
    Object.getPrototypeOf(module_or_path) === Object.prototype
  ) {
    ({ module_or_path } = module_or_path)
  }
  if (module_or_path === undefined) {
    module_or_path = new URL("social_media_core_bg.wasm", import.meta.url)
  }
  if (
    typeof module_or_path === "string" ||
    (typeof Request === "function" && module_or_path instanceof Request) ||
    (typeof URL === "function" && module_or_path instanceof URL)
  ) {
    const response = await fetch(module_or_path)
    if (!response.ok) {
      throw new Error(
        `failed to fetch Wasm: ${response.status} ${response.statusText} fetching '${response.url}'`,
      )
    }
    module_or_path = await response.arrayBuffer()
  }
  if (module_or_path instanceof WebAssembly.Module) {
    return finalize(new WebAssembly.Instance(module_or_path, {}))
  }
  const { instance } = await WebAssembly.instantiate(module_or_path, {})
  return finalize(instance)
}

function allocate(size) {
  const bytes = size === 0 ? 1 : size
  const ptr = wasm.blood_alloc(bytes, 1) >>> 0
  if (ptr === 0) throw new Error("Social media wasm allocation failed")
  return { ptr, size: bytes }
}

function callJsonExport(name, inputs) {
  if (wasm === null) throw new Error("Social media wasm is not initialized")
  const buffers = inputs.map((input) => {
    const bytes = input instanceof Uint8Array ? input : encoder.encode(input)
    const buf = allocate(bytes.length)
    new Uint8Array(wasm.memory.buffer, buf.ptr, bytes.length).set(bytes)
    return { ...buf, length: bytes.length }
  })

  const free = (buf) => wasm.blood_free(buf.ptr, buf.size)

  try {
    const run = (capacity) => {
      const out = allocate(capacity)
      const args = []
      for (const buf of buffers) {
        args.push(buf.ptr, buf.length)
      }
      args.push(out.ptr, capacity)
      let packed
      try {
        packed = wasm[name](...args)
      } catch (cause) {
        free(out)
        throw cause
      }
      const value = typeof packed === "bigint" ? packed : BigInt(packed)
      const status = Number(value >> 32n)
      const amount = Number(value & 0xffffffffn)
      if (status === 0) {
        const result = new Uint8Array(wasm.memory.buffer, out.ptr, amount).slice()
        free(out)
        return { result }
      }
      free(out)
      if (status === 1) return { needed: amount }
      throw new Error("The video metadata could not be read.")
    }

    let outcome = run(65536)
    if (outcome.needed !== undefined) outcome = run(outcome.needed)
    if (outcome.result === undefined) throw new Error("The video metadata could not be read.")
    return JSON.parse(decoder.decode(outcome.result))
  } finally {
    for (const buf of buffers) free(buf)
  }
}

function facebookMatches(input) {
  try {
    const host = new URL(input).hostname.toLowerCase()
    return host === "fb.watch" || host === "facebook.com" || host.endsWith(".facebook.com")
  } catch {
    return false
  }
}

function facebookVideoId(input) {
  try {
    const url = new URL(input)
    const segments = url.pathname.split("/").filter(Boolean)
    const numeric = (value) => value && /^\d{5,25}$/.test(value) ? value : null
    if (
      segments[0] === "watch" ||
      segments[0] === "video.php" ||
      (segments[0] === "video" && segments[1] === "video.php")
    ) {
      return numeric(url.searchParams.get("v") ?? undefined)
    }
    if (segments[0] === "reel") return numeric(segments[1])
    const videosAt = segments.indexOf("videos")
    if (videosAt >= 0) {
      for (let index = segments.length - 1; index > videosAt; index -= 1) {
        const id = numeric(segments[index])
        if (id) return id
      }
    }
    return null
  } catch {
    return null
  }
}

function facebookEmbedUrl(input) {
  const id = facebookVideoId(input)
  return id ? `https://www.facebook.com/video/embed?video_id=${id}` : null
}

function instagramEmbedUrls(input) {
  try {
    const url = new URL(input)
    const segments = url.pathname.split("/").filter(Boolean)
    for (let index = 0; index < segments.length; index += 1) {
      if (["p", "reel", "reels", "tv"].includes(segments[index]) && segments[index + 1]) {
        const base = `https://www.instagram.com/${segments[index]}/${segments[index + 1]}`
        return [`${base}/embed/captioned/`, `${base}/embed/`]
      }
    }
    return []
  } catch {
    return []
  }
}

function parseFacebook(formatsHtml, metadataHtml, finalUrl) {
  return callJsonExport("resolve_facebook", [formatsHtml, metadataHtml, finalUrl])
}

function parseYoutube(playerText, videoId, webpageUrl) {
  return callJsonExport("resolve_youtube", [playerText, videoId, webpageUrl])
}

function parseInstagram(html, finalUrl) {
  return callJsonExport("resolve_instagram", [html, finalUrl])
}

export class MediaResolver {
  constructor(fetchBridge) {
    this.__fetch = fetchBridge
    this.__freed = false
  }

  free() {
    this.__freed = true
  }

  async __request(url, init) {
    const response = await this.__fetch(url, init)
    const text = await response.text()
    return {
      status: response.status,
      ok: response.ok,
      finalUrl: response.headers?.get?.("x-yohaku-final-url") || url,
      text,
    }
  }

  async __resolveFacebook(url) {
    const headers = {
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
      "user-agent": FACEBOOK_USER_AGENT,
    }
    const page = await this.__request(url, { method: "GET", headers })
    if (!page.ok) throw new Error(`Facebook rejected this request (HTTP ${page.status}).`)
    const finalUrl = page.finalUrl
    const result = parseFacebook(page.text, page.text, finalUrl)
    if (!result.error) return result
    const pageError = result.error
    const embedUrl = facebookEmbedUrl(finalUrl)
    if (!embedUrl) throw new Error(pageError)
    const embed = await this.__request(embedUrl, { method: "GET", headers })
    if (!embed.ok) throw new Error(pageError)
    const merged = parseFacebook(embed.text, page.text, finalUrl)
    if (merged.error) throw new Error(pageError)
    return merged
  }

  async __resolveYoutube(url) {
    let videoId = null
    try {
      videoId = new URL(url).searchParams.get("v")
    } catch {
      videoId = null
    }
    if (!videoId) throw new Error("Unsupported URL: no video id.")
    let firstError = null
    for (const client of YOUTUBE_PLAYER_CLIENTS) {
      const response = await this.__request("https://www.youtube.com/youtubei/v1/player", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "user-agent": client.userAgent,
          "x-youtube-client-name": String(client.nameId),
          "x-youtube-client-version": client.version,
        },
        body: JSON.stringify({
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
        }),
      })
      if (!response.ok) {
        if (!firstError) firstError = `YouTube rejected this request (HTTP ${response.status}).`
        continue
      }
      const result = parseYoutube(response.text, videoId, url)
      if (!result.error) return result
      if (!firstError) firstError = result.error
    }
    throw new Error(firstError || "YouTube could not resolve this video.")
  }

  async __resolveInstagram(url) {
    const headers = {
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
      "user-agent": INSTAGRAM_USER_AGENT,
      "x-ig-app-id": "936619743392459",
    }
    let pageError = null
    let finalUrl = url
    const page = await this.__request(url, { method: "GET", headers })
    if (page.ok) {
      finalUrl = page.finalUrl
      const result = parseInstagram(page.text, finalUrl)
      if (!result.error) return result
      pageError = result.error
    } else {
      pageError = `Instagram rejected this request (HTTP ${page.status}).`
    }
    for (const embedUrl of instagramEmbedUrls(finalUrl)) {
      const embed = await this.__request(embedUrl, { method: "GET", headers })
      if (!embed.ok) continue
      const result = parseInstagram(embed.text, finalUrl)
      if (!result.error) return result
    }
    throw new Error(pageError || "This Instagram post does not expose a downloadable video.")
  }

  async resolve(url) {
    await init()
    if (this.__freed) throw new Error("The media resolver has been freed.")
    if (facebookMatches(url)) return this.__resolveFacebook(url)
    let host = ""
    try {
      host = new URL(url).hostname.toLowerCase()
    } catch {
      host = ""
    }
    if (host === "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      return this.__resolveYoutube(url)
    }
    if (host.endsWith("instagram.com")) return this.__resolveInstagram(url)
    throw new Error("Unsupported URL.")
  }
}

if (Symbol.dispose) MediaResolver.prototype[Symbol.dispose] = MediaResolver.prototype.free
