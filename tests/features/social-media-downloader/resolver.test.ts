import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { MediaResolver, initSync } from "@/libs/wasm/social-media-core/social_media_core.js"

const wasmPath = new URL(
  "../../../src/libs/wasm/social-media-core/social_media_core_bg.wasm",
  import.meta.url,
)

initSync({ module: readFileSync(wasmPath) })

const PLAYER_JS = `
var H = {
  reverse: function (a) { a.reverse() },
  swap: function (a, b) { var c = a[0]; a[0] = a[b % a.length]; a[b % a.length] = c }
};
function sig(a) { a = a.split(""); H.reverse(a); H.swap(a, 2); return a.join("") }
var nfd = [nsig];
function nsig(a) { a = a.split(""); a.reverse(); return a.join("") }
var helper = { set: function (key, value) { return value } };
helper.set("signature", sig(decodeURIComponent("abc")));
helper.set("n", nfd[0](decodeURIComponent("abc")));
`

const PLAYER_JSON = JSON.stringify({
  playabilityStatus: { status: "OK" },
  videoDetails: {
    videoId: "abc123",
    title: "Sample video",
    lengthSeconds: "60",
    author: "Creator",
    isLiveContent: false,
  },
  streamingData: {
    formats: [
      {
        itag: 18,
        url: "https://rr.googlevideo.com/videoplayback?n=abcdef&x=1",
        mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"',
        bitrate: 500000,
        width: 640,
        height: 360,
        fps: 30,
      },
      {
        itag: 137,
        signatureCipher:
          "s=0123456789&sp=sig&url=https%3A%2F%2Frr.googlevideo.com%2Fvideoplayback%3Fid%3D137",
        mimeType: 'video/mp4; codecs="avc1.640028"',
        bitrate: 2500000,
        width: 1920,
        height: 1080,
        fps: 30,
      },
    ],
  },
})

const INSTAGRAM_GRAPHQL = JSON.stringify({
  data: {
    xdt_shortcode_media: {
      is_video: true,
      video_url: "https://scontent.cdninstagram.example/v/progressive.mp4",
      dimensions: { width: 720, height: 1280 },
      video_duration: 12.5,
      owner: { username: "creator" },
      edge_media_to_caption: { edges: [{ node: { text: "Sample caption" } }] },
      dash_info: {
        video_dash_manifest:
          '<MPD><Period><AdaptationSet contentType="video"><Representation mimeType="video/mp4" codecs="avc1.4D401F" bandwidth="1500000" width="1280" height="720" frameRate="30000/1001"><BaseURL>https://scontent.cdninstagram.example/v/dash-720.mp4?a=1&amp;b=2</BaseURL></Representation></AdaptationSet><AdaptationSet contentType="audio"><Representation mimeType="audio/mp4" codecs="mp4a.40.2" bandwidth="96000" audioSamplingRate="48000"><BaseURL>https://scontent.cdninstagram.example/v/dash-audio.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>',
      },
    },
  },
})

describe("MediaResolver", () => {
  it("solves YouTube signatureCipher and n parameters with the player JS", async () => {
    const bridge = async (url: string) => {
      if (url.includes("iframe_api")) return new Response("player/1234abcd/en_US", { status: 200 })
      if (url.includes("base.js")) return new Response(PLAYER_JS, { status: 200 })

      if (url.includes("visitor_id")) {
        return new Response(JSON.stringify({ responseContext: { visitorData: "VISITOR" } }), {
          status: 200,
        })
      }

      if (url.includes("youtubei/v1/player")) return new Response(PLAYER_JSON, { status: 200 })

      return new Response("not found", { status: 404 })
    }
    const resolver = new MediaResolver(bridge)
    const info = await resolver.resolve("https://www.youtube.com/watch?v=abc123")

    expect(info.formats).toHaveLength(2)
    expect(info.formats[0].url).toContain("n=fedcba")
    expect(info.formats[1].url).toContain("sig=7896543210")
    expect(
      info.formats.every((format: { signature_cipher?: string }) => !format.signature_cipher),
    ).toBe(true)
    resolver.free()
  })

  it("resolves Instagram GraphQL media and DASH formats", async () => {
    const bridge = async (url: string) => {
      if (url.includes("graphql/query")) return new Response(INSTAGRAM_GRAPHQL, { status: 200 })

      return new Response("not found", { status: 404 })
    }
    const resolver = new MediaResolver(bridge)
    const info = await resolver.resolve("https://www.instagram.com/reel/Cxample123/")

    expect(info).toMatchObject({
      id: "Cxample123",
      title: "Sample caption",
      uploader: "creator",
      webpage_url: "https://www.instagram.com/p/Cxample123/",
    })
    expect(info.duration).toEqual({ secs: 12, nanos: 500_000_000 })
    expect(info.formats).toHaveLength(3)
    expect(info.formats[0].url).toBe("https://scontent.cdninstagram.example/v/progressive.mp4")
    expect(info.formats[1].url).toBe("https://scontent.cdninstagram.example/v/dash-720.mp4?a=1&b=2")
    expect(info.formats[1].video).toMatchObject({
      width: 1280,
      height: 720,
      codec: "avc1.4D401F",
    })
    expect(info.formats[2].audio).toMatchObject({
      codec: "mp4a.40.2",
      bitrate: 96000,
      sample_rate: 48000,
    })
    resolver.free()
  })
})
