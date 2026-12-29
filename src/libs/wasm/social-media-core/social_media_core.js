/* @ts-self-types="./social_media_core.d.ts" */

import { getFromPrepared, preprocessPlayer } from "./youtube-solver-core.js"

const FACEBOOK_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

const YOUTUBE_WEB_CLIENT = {
  name: "WEB",
  version: "2.20240620.05.00",
  nameId: 1,
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  context: {},
}

const YOUTUBE_ANDROID_VR_CLIENT = {
  name: "ANDROID_VR",
  version: "1.60.19",
  nameId: 28,
  userAgent: "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; GB) gzip",
  context: {
    androidSdkVersion: 32,
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    osName: "Android",
    osVersion: "12",
  },
}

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

const YOUTUBE_TV_CLIENT = {
  name: "TVHTML5",
  version: "7.20250312.16.00",
  nameId: 7,
  userAgent: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version",
  context: {},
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

const YOUTUBE_PLAYER_CLIENTS = [
  YOUTUBE_ANDROID_VR_CLIENT,
  YOUTUBE_IOS_CLIENT,
  YOUTUBE_TV_CLIENT,
  YOUTUBE_ANDROID_CLIENT,
]

const INSTAGRAM_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
const INSTAGRAM_APP_ID = "936619743392459"
const INSTAGRAM_DOC_ID = "27128499623469141"

const solvedYoutubePlayers = new Map()

function balancedBraces(source) {
  if (!source.startsWith("{")) return null
  let depth = 0
  let quote = null
  let escaped = false
  for (let index = 0; index < source.length; index += 1) {
    const ch = source[index]
    if (quote !== null) {
      if (escaped) escaped = false
      else if (ch === "\\") escaped = true
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch
      continue
    }
    if (ch === "{") depth += 1
    else if (ch === "}") {
      depth -= 1
      if (depth === 0) return source.slice(0, index + 1)
    }
  }
  return null
}

function findFunctionDecl(js, name) {
  for (const pattern of [
    `var ${name}=function`,
    `var ${name} =function`,
    `var ${name}= function`,
    `var ${name} = function`,
    `${name}=function`,
    `${name} = function`,
    `function ${name}`,
  ]) {
    const pos = js.indexOf(pattern)
    if (pos >= 0) return pos
  }
  return -1
}

function resolveFunctionBody(js, name) {
  const decl = findFunctionDecl(js, name)
  if (decl < 0) return null
  const argStart = js.indexOf("(", decl)
  if (argStart < 0) return null
  const argEnd = js.indexOf(")", argStart)
  if (argEnd < 0) return null
  const arg = js.slice(argStart + 1, argEnd).trim()
  const braceStart = js.indexOf("{", argEnd)
  if (braceStart < 0) return null
  const body = balancedBraces(js.slice(braceStart))
  if (!body) return null
  return { arg, inner: body.slice(1, -1) }
}

function bodyHasSplitJoinShape(inner, arg) {
  const normalized = inner.replace(/\s+/g, "")
  return (
    normalized.includes(`${arg}=${arg}.split("")`) &&
    normalized.includes(`return${arg}.join("")`)
  )
}

function findObjectDecl(js, name) {
  for (const pattern of [`var ${name}=`, `var ${name} =`, `${name}=`]) {
    let from = 0
    while (from < js.length) {
      const pos = js.indexOf(pattern, from)
      if (pos < 0) break
      const before = pos === 0 ? "" : js.slice(Math.max(0, pos - 1), pos)
      const okBefore = before === "" || !/[A-Za-z0-9_$]/.test(before)
      const after = js.slice(pos + pattern.length)
      if (okBefore && after.trimStart().startsWith("{")) return pos
      from = pos + pattern.length
    }
  }
  return -1
}

function extractVarObject(js, name) {
  const pos = findObjectDecl(js, name)
  if (pos < 0) return null
  const braceStart = js.indexOf("{", pos)
  if (braceStart < 0) return null
  const body = balancedBraces(js.slice(braceStart))
  if (!body) return null
  return `var ${name}=${body};`
}

function emitSig(js, arg, inner) {
  let emitted = ""
  const seen = []
  const helperRe = /([\w$]+)\.[\w$]+\(/g
  let match
  while ((match = helperRe.exec(inner))) {
    const obj = match[1]
    if (obj === arg || !obj || seen.includes(obj)) continue
    seen.push(obj)
    const decl = extractVarObject(js, obj)
    if (decl) emitted += `${decl}\n`
  }
  return `${emitted}function sig(${arg}){${inner}}`
}

function extractSigSource(js) {
  const callSitePatterns = [
    /\.set\(\s*"(?:signature|sig)"\s*,\s*(?:encodeURIComponent\s*\(\s*)?([A-Za-z0-9$]+)\(/g,
    /[A-Za-z0-9$]\s*=\s*([A-Za-z0-9$]+)\(\s*decodeURIComponent\(/g,
    /&&\s*[A-Za-z0-9$]+\.set\([^,]+,\s*(?:encodeURIComponent\s*\(\s*)?([A-Za-z0-9$]+)\(/g,
  ]
  for (const re of callSitePatterns) {
    let match
    while ((match = re.exec(js))) {
      const name = match[1]
      if (!name || name === "decodeURIComponent" || name === "encodeURIComponent") continue
      const body = resolveFunctionBody(js, name)
      if (body && bodyHasSplitJoinShape(body.inner, body.arg)) {
        return emitSig(js, body.arg, body.inner)
      }
    }
  }

  const headerRe = /function\s*\(\s*([\w$]+)\s*\)\s*\{/g
  let match
  while ((match = headerRe.exec(js))) {
    const arg = match[1]
    const braceStart = match.index + match[0].length - 1
    const body = balancedBraces(js.slice(braceStart))
    if (!body) continue
    const inner = body.slice(1, -1)
    if (bodyHasSplitJoinShape(inner, arg)) return emitSig(js, arg, inner)
  }
  return null
}

function findNsigDispatchArray(js) {
  const patterns = [
    /\.set\(\s*"n"\s*,\s*([A-Za-z0-9$]+)\[\d+\]\(/g,
    /=\s*([A-Za-z0-9$]+)\[\d+\]\([A-Za-z0-9$]+\)/g,
  ]
  for (const re of patterns) {
    const match = re.exec(js)
    if (match) return match[1]
  }
  return null
}

function extractNsigSource(js) {
  const arrayName = findNsigDispatchArray(js)
  const tableRe = /var\s+([\w$]+)\s*=\s*\[\s*([\w$]+)\s*\]/g
  const tables = [...js.matchAll(tableRe)]
  let fnName = null
  if (arrayName) {
    for (const match of tables) {
      if (match[1] === arrayName && findFunctionDecl(js, match[2]) >= 0) {
        fnName = match[2]
        break
      }
    }
  }
  if (!fnName) {
    for (const match of tables) {
      if (findFunctionDecl(js, match[2]) >= 0) {
        fnName = match[2]
        break
      }
    }
  }
  if (!fnName) return null
  const body = resolveFunctionBody(js, fnName)
  if (!body) return null
  return `function nsig(${body.arg}){${body.inner}}`
}

function extractSignatureTimestamp(js) {
  const match = /(?:signatureTimestamp|sts)\s*:\s*([0-9]{4,})/.exec(js)
  return match ? Number(match[1]) : undefined
}

function compilePlayerJs(js) {
  const sts = extractSignatureTimestamp(js)
  let sig = null
  let nsig = null
  const sigSource = extractSigSource(js)
  if (sigSource) {
    try {
      sig = new Function(`${sigSource}; return sig;`)()
    } catch {
      sig = null
    }
  }
  const nsigSource = extractNsigSource(js)
  if (nsigSource) {
    try {
      nsig = new Function(`${nsigSource}; return nsig;`)()
    } catch {
      nsig = null
    }
  }
  return { sig, nsig, sts, source: js }
}

function prepareChallengeSolvers(player) {
  if (!player?.source) return null
  if (player.preparedSolvers !== undefined) return player.preparedSolvers
  try {
    const prepared = preprocessPlayer(player.source)
    player.preparedSolvers = getFromPrepared(prepared)
  } catch {
    player.preparedSolvers = null
  }
  return player.preparedSolvers
}

function youtubeSolversFor(player) {
  if (player?.sig && player?.nsig) return { sig: player.sig, nsig: player.nsig }
  const prepared = prepareChallengeSolvers(player)
  if (prepared && (prepared.sig || prepared.n)) {
    return {
      sig: prepared.sig ?? player?.sig ?? null,
      nsig: prepared.n ?? player?.nsig ?? null,
    }
  }
  return { sig: player?.sig ?? null, nsig: player?.nsig ?? null }
}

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

function urlHasNParam(url) {
  try {
    return new URL(url).searchParams.has("n")
  } catch {
    return false
  }
}

function solveYoutubeFormat(format, solvers) {
  let url = format.url
  if (typeof format.signature_cipher === "string" && format.signature_cipher.length > 0) {
    if (!solvers || !solvers.sig) return null
    const params = new URLSearchParams(format.signature_cipher)
    const s = params.get("s")
    const baseUrl = params.get("url")
    const sp = params.get("sp") || "signature"
    if (!s || !baseUrl) return null
    let solved
    try {
      solved = solvers.sig(s)
    } catch {
      return null
    }
    if (typeof solved !== "string") return null
    const separator = baseUrl.includes("?") ? "&" : "?"
    url = `${baseUrl}${separator}${sp}=${solved}`
  }
  if (!url) return null
  if (urlHasNParam(url)) {
    if (!solvers || !solvers.nsig) return null
    try {
      const parsed = new URL(url)
      const solved = solvers.nsig(parsed.searchParams.get("n"))
      if (typeof solved !== "string") return null
      parsed.searchParams.set("n", solved)
      url = parsed.toString()
    } catch {
      return null
    }
  }
  return { ...format, url, signature_cipher: undefined }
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

  async __visitorData() {
    if (this.__visitorDataPromise !== undefined) return this.__visitorDataPromise
    this.__visitorDataPromise = (async () => {
      try {
        const response = await this.__request("https://www.youtube.com/youtubei/v1/visitor_id", {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            "user-agent": YOUTUBE_WEB_CLIENT.userAgent,
            "x-youtube-client-name": String(YOUTUBE_WEB_CLIENT.nameId),
            "x-youtube-client-version": YOUTUBE_WEB_CLIENT.version,
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: YOUTUBE_WEB_CLIENT.name,
                clientVersion: YOUTUBE_WEB_CLIENT.version,
                hl: "en",
                gl: "US",
              },
            },
          }),
        })
        if (!response.ok) return null
        const data = JSON.parse(response.text)
        const value = data?.responseContext?.visitorData
        return typeof value === "string" ? value : null
      } catch {
        return null
      }
    })()
    return this.__visitorDataPromise
  }

  async __solvedYoutubePlayer() {
    try {
      const iframe = await this.__request("https://www.youtube.com/iframe_api", {
        method: "GET",
        headers: { accept: "*/*", "user-agent": YOUTUBE_WEB_CLIENT.userAgent },
      })
      if (!iframe.ok) return null
      const match = /player\\?\/([0-9a-fA-F]{8})\\?\//.exec(iframe.text)
      if (!match) return null
      const version = match[1]
      if (solvedYoutubePlayers.has(version)) return solvedYoutubePlayers.get(version)
      const response = await this.__request(
        `https://www.youtube.com/s/player/${version}/player_ias.vflset/en_US/base.js`,
        {
          method: "GET",
          headers: { accept: "*/*", "user-agent": YOUTUBE_WEB_CLIENT.userAgent },
        },
      )
      if (!response.ok) return null
      const solved = compilePlayerJs(response.text)
      solvedYoutubePlayers.set(version, solved)
      return solved
    } catch {
      return null
    }
  }

  async __resolveYoutube(url) {
    let videoId = null
    try {
      videoId = new URL(url).searchParams.get("v")
    } catch {
      videoId = null
    }
    if (!videoId) throw new Error("Unsupported URL: no video id.")
    const player = await this.__solvedYoutubePlayer()
    const visitorData = await this.__visitorData()
    let firstError = null
    for (const client of YOUTUBE_PLAYER_CLIENTS) {
      const clientContext = {
        clientName: client.name,
        clientVersion: client.version,
        hl: "en",
        gl: "US",
        ...client.context,
      }
      if (
        client === YOUTUBE_ANDROID_VR_CLIENT &&
        typeof visitorData === "string" &&
        visitorData.length > 0
      ) {
        clientContext.visitorData = visitorData
      }
      const body = {
        videoId,
        context: { client: clientContext },
        contentCheckOk: true,
        racyCheckOk: true,
      }
      if (player && player.sts !== undefined) {
        body.playbackContext = { contentPlaybackContext: { signatureTimestamp: player.sts } }
      }
      let response
      try {
        response = await this.__request("https://www.youtube.com/youtubei/v1/player", {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            "user-agent": client.userAgent,
            "x-youtube-client-name": String(client.nameId),
            "x-youtube-client-version": client.version,
          },
          body: JSON.stringify(body),
        })
      } catch (cause) {
        if (!firstError) firstError = cause instanceof Error ? cause.message : String(cause)
        continue
      }
      if (!response.ok) {
        if (!firstError) firstError = `YouTube rejected this request (HTTP ${response.status}).`
        continue
      }
      const result = parseYoutube(response.text, videoId, url)
      if (result.error) {
        if (!firstError) firstError = result.error
        continue
      }
      const formats = []
      let solvers = null

      for (const format of result.formats) {
        const needsSolver =
          Boolean(format.signature_cipher) || (Boolean(format.url) && urlHasNParam(format.url))

        if (needsSolver && solvers === null) solvers = youtubeSolversFor(player)

        const solved = solveYoutubeFormat(format, solvers)
        if (solved && solved.url) formats.push(solved)
      }
      if (formats.length === 0) {
        if (!firstError) firstError = "No playable formats were found for this video."
        continue
      }
      for (const format of formats) delete format.signature_cipher
      return { ...result, formats }
    }
    throw new Error(firstError || "YouTube could not resolve this video.")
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
    if (host === "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      return this.__resolveYoutube(url)
    }
    if (host.endsWith("instagram.com")) return this.__resolveInstagram(url)
    throw new Error("Unsupported URL.")
  }
}

if (Symbol.dispose) MediaResolver.prototype[Symbol.dispose] = MediaResolver.prototype.free
