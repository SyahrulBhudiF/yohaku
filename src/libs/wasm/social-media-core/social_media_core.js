/* @ts-self-types="./social_media_core.d.ts" */

const FACEBOOK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

const INSTAGRAM_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
const INSTAGRAM_APP_ID = "936619743392459"
const INSTAGRAM_DOC_ID = "27128499623469141"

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

function parseInstagram(html, finalUrl) {
  return callJsonExport("resolve_instagram", [html, finalUrl])
}

function parseInstagramGraphql(graphqlText, code) {
  return callJsonExport("resolve_instagram_graphql", [graphqlText, code])
}

function instagramClassify(url) {
  try {
    const parsed = new URL(url)
    let host = parsed.hostname.toLowerCase()
    if (host.startsWith("www.")) host = host.slice(4)
    if (!(host === "instagram.com" || host.endsWith(".instagram.com"))) return null
    const segments = parsed.pathname.split("/").filter(Boolean)
    if (segments[0] === "share" && segments.length >= 2) {
      return { kind: "share", path: `/${segments.join("/")}` }
    }
    let previous = null
    for (const segment of segments) {
      if (previous && ["p", "reel", "reels", "tv"].includes(previous) && /^[A-Za-z0-9_-]{5,}$/.test(segment)) {
        return { kind: "post", code: segment }
      }
      previous = segment
    }
    return null
  } catch {
    return null
  }
}

function instagramShortcodeFromUrl(url) {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean)
    let previous = null
    for (const segment of segments) {
      if (previous && ["p", "reel", "reels", "tv"].includes(previous) && /^[A-Za-z0-9_-]{5,}$/.test(segment)) {
        return segment
      }
      previous = segment
    }
    return null
  } catch {
    return null
  }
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

  async __instagramTokens() {
    if (this.__instagramTokensPromise !== undefined) return this.__instagramTokensPromise
    this.__instagramTokensPromise = (async () => {
      try {
        const response = await this.__request("https://www.instagram.com/", {
          method: "GET",
          headers: {
            accept: "text/html,application/xhtml+xml",
            "user-agent": INSTAGRAM_USER_AGENT,
          },
        })
        if (!response.ok) return { csrf: null, lsd: null, av: null }
        const csrf = /"csrf_token":"([^"]+)"/.exec(response.text)?.[1] ?? null
        const lsd = /"LSD",\[\],\{[^}]*"token":"([^"]+)"/.exec(response.text)?.[1] ?? null
        const av = /"IG_USER_EIMU":"?(\d+)/.exec(response.text)?.[1] ?? null
        return { csrf, lsd, av }
      } catch {
        return { csrf: null, lsd: null, av: null }
      }
    })()
    return this.__instagramTokensPromise
  }

  async __resolveInstagram(url) {
    const headers = {
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
      "user-agent": INSTAGRAM_USER_AGENT,
      "x-ig-app-id": INSTAGRAM_APP_ID,
    }
    let finalUrl = url
    let graphqlError = null
    let pageError = null
    const classified = instagramClassify(url)
    let code = classified?.kind === "post" ? classified.code : null
    if (classified?.kind === "share") {
      const share = await this.__request(`https://www.instagram.com${classified.path}`, {
        method: "GET",
        headers,
      })
      if (share.ok) {
        finalUrl = share.finalUrl
        code = instagramShortcodeFromUrl(finalUrl)
        if (!code) graphqlError = `share link did not resolve to a post: ${finalUrl}`
      } else {
        pageError = `Instagram rejected this request (HTTP ${share.status}).`
      }
    }
    if (code) {
      const tokens = await this.__instagramTokens()
      const variables = JSON.stringify({
        shortcode: code,
        __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
      })
      const params = new URLSearchParams()
      params.set("variables", variables)
      params.set("doc_id", INSTAGRAM_DOC_ID)
      params.set("server_timestamps", "true")
      if (tokens.lsd) params.set("lsd", tokens.lsd)
      if (tokens.av) params.set("av", tokens.av)
      const graphqlHeaders = {
        "user-agent": INSTAGRAM_USER_AGENT,
        "content-type": "application/x-www-form-urlencoded",
        "x-ig-app-id": INSTAGRAM_APP_ID,
        "x-fb-friendly-name": "PolarisPostRootQuery",
        "x-asbd-id": "129477",
        "x-requested-with": "XMLHttpRequest",
        accept: "*/*",
        origin: "https://www.instagram.com",
        referer: `https://www.instagram.com/p/${code}/`,
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
      }
      if (tokens.csrf) graphqlHeaders["x-csrftoken"] = tokens.csrf
      if (tokens.lsd) graphqlHeaders["x-fb-lsd"] = tokens.lsd
      const response = await this.__request("https://www.instagram.com/api/graphql", {
        method: "POST",
        headers: graphqlHeaders,
        body: params.toString(),
      })
      if (response.status === 404) throw new Error(`post ${code} not found`)
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        graphqlError = `Instagram rejected the request (HTTP ${response.status}); retry with cookies`
      } else if (!response.ok) {
        graphqlError = `GraphQL request failed with HTTP ${response.status}`
      } else {
        const result = parseInstagramGraphql(response.text, code)
        if (!result.error) return result
        graphqlError = result.error
      }
    }

    const page = await this.__request(finalUrl, { method: "GET", headers })
    if (page.ok) {
      finalUrl = page.finalUrl || finalUrl
      const result = parseInstagram(page.text, finalUrl)
      if (!result.error) return result
      pageError = result.error
    } else if (!pageError) {
      pageError = `Instagram rejected this request (HTTP ${page.status}).`
    }
    for (const embedUrl of instagramEmbedUrls(finalUrl)) {
      const embed = await this.__request(embedUrl, { method: "GET", headers })
      if (!embed.ok) continue
      const result = parseInstagram(embed.text, finalUrl)
      if (!result.error) return result
    }
    throw new Error(graphqlError || pageError || "This Instagram post does not expose a downloadable video.")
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
    if (host.endsWith("instagram.com")) return this.__resolveInstagram(url)
    throw new Error("Unsupported URL.")
  }
}

if (Symbol.dispose) MediaResolver.prototype[Symbol.dispose] = MediaResolver.prototype.free
