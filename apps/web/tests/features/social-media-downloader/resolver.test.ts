import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { MediaResolver, initSync } from "@/libs/wasm/social-media-core/social_media_core.js"

const wasmPath = new URL(
  "../../../src/libs/wasm/social-media-core/social_media_core_bg.wasm",
  import.meta.url,
)

initSync({ module: readFileSync(wasmPath) })

const INSTAGRAM_HOME =
  '<html><script>{"csrf_token":"CSRF","LSD",[],{"token":"LSDTOKEN"},"IG_USER_EIMU":"129477"}</script></html>'

const INSTAGRAM_GRAPHQL = JSON.stringify({
  data: {
    xdt_api__v1__media__shortcode__web_info: {
      items: [
        {
          media_type: 2,
          code: "Cxample123",
          pk: "123",
          user: { username: "creator" },
          caption: { text: "Sample caption" },
          video_duration: 12.5,
          original_width: 720,
          original_height: 1280,
          video_versions: [
            {
              url: "https://scontent.cdninstagram.example/v/progressive.mp4",
              width: 720,
              height: 1280,
            },
          ],
          dash_info: {
            video_dash_manifest:
              '<MPD><Period><AdaptationSet contentType="video"><Representation mimeType="video/mp4" codecs="avc1.4D401F" bandwidth="1500000" width="1280" height="720" frameRate="30000/1001"><BaseURL>https://scontent.cdninstagram.example/v/dash-720.mp4?a=1&amp;b=2</BaseURL></Representation></AdaptationSet><AdaptationSet contentType="audio"><Representation mimeType="audio/mp4" codecs="mp4a.40.2" bandwidth="96000" audioSamplingRate="48000"><BaseURL>https://scontent.cdninstagram.example/v/dash-audio.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>',
          },
        },
      ],
    },
  },
})

describe("MediaResolver", () => {
  it("resolves Instagram GraphQL media and DASH formats with the current query", async () => {
    let graphqlRequest: { url: string; headers: Headers; body: string } | undefined
    const bridge = async (url: string, init?: RequestInit) => {
      if (url === "https://www.instagram.com/") return new Response(INSTAGRAM_HOME, { status: 200 })

      if (url === "https://www.instagram.com/api/graphql") {
        graphqlRequest = {
          url,
          headers: new Headers(init?.headers),
          body: typeof init?.body === "string" ? init.body : "",
        }

        return new Response(INSTAGRAM_GRAPHQL, { status: 200 })
      }

      if (url.endsWith("/embed/") || url.endsWith("/embed/captioned/")) {
        return new Response("not found", { status: 404 })
      }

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
    expect(info.formats[0]?.url).toBe("https://scontent.cdninstagram.example/v/progressive.mp4")
    expect(info.formats[1]?.url).toBe(
      "https://scontent.cdninstagram.example/v/dash-720.mp4?a=1&b=2",
    )
    expect(info.formats[1]?.video).toMatchObject({
      width: 1280,
      height: 720,
      codec: "avc1.4D401F",
    })
    expect(info.formats[2]?.audio).toMatchObject({
      codec: "mp4a.40.2",
      bitrate: 96000,
      sample_rate: 48000,
    })
    expect(graphqlRequest?.body).toContain("doc_id=27128499623469141")
    expect(graphqlRequest?.body).toContain("lsd=LSDTOKEN")
    expect(graphqlRequest?.body).toContain("av=129477")
    expect(graphqlRequest?.body).toContain("PolarisAIGMMediaWebLabelEnabledrelayprovider")
    expect(graphqlRequest?.headers.get("x-csrftoken")).toBe("CSRF")
    expect(graphqlRequest?.headers.get("x-fb-friendly-name")).toBe("PolarisPostRootQuery")
    resolver.free()
  })

  it("follows Instagram share redirects to the canonical post", async () => {
    const bridge = async (url: string) => {
      if (url.startsWith("https://www.instagram.com/share/abc123")) {
        return new Response("<html></html>", {
          status: 200,
          headers: { "x-yohaku-final-url": "https://www.instagram.com/reel/Cxample123/" },
        })
      }

      if (url === "https://www.instagram.com/") return new Response(INSTAGRAM_HOME, { status: 200 })

      if (url === "https://www.instagram.com/api/graphql") {
        return new Response(INSTAGRAM_GRAPHQL, { status: 200 })
      }

      return new Response("not found", { status: 404 })
    }
    const resolver = new MediaResolver(bridge)
    const info = await resolver.resolve("https://www.instagram.com/share/abc123/")

    expect(info.id).toBe("Cxample123")
    expect(info.webpage_url).toBe("https://www.instagram.com/p/Cxample123/")
    resolver.free()
  })

  it("reports Instagram rate limits and login walls", async () => {
    const makeResolver = (graphqlBody: string, pageBody: string) => {
      const bridge = async (url: string) => {
        if (url === "https://www.instagram.com/")
          return new Response(INSTAGRAM_HOME, { status: 200 })

        if (url === "https://www.instagram.com/api/graphql") {
          return new Response(graphqlBody, { status: 200 })
        }

        if (url.startsWith("https://www.instagram.com/reel/Cxample123/")) {
          return new Response(pageBody, { status: 200 })
        }

        return new Response("<html>login</html>", { status: 200 })
      }

      return new MediaResolver(bridge)
    }

    const limited = makeResolver(
      JSON.stringify({ errors: [{ message: "Rate limit exceeded", code: 1675004 }] }),
      "<html>not found</html>",
    )

    await expect(limited.resolve("https://www.instagram.com/reel/Cxample123/")).rejects.toThrow(
      /rate limit/,
    )
    limited.free()

    const walled = makeResolver(
      JSON.stringify({ data: {} }),
      "<html>You must log in to continue.</html>",
    )

    await expect(walled.resolve("https://www.instagram.com/reel/Cxample123/")).rejects.toThrow(
      /login wall/,
    )
    walled.free()
  })

  it("handles Open Graph aliases and malformed metadata without trapping", async () => {
    const page =
      '<html><head><!-- <meta property="og:title" content="Hidden"> --><META PROPERTY="og:title" CONTENT=""><meta property=\'og:title\' content=\'   \'><meta property="og:title" content="Bad &#xFFFFFF; title"><meta property="og:video:url" content="https://scontent.cdninstagram.example/v/meta.mp4?a=1&amp;b=2"></head></html>'
    const bridge = async (url: string) => {
      if (url === "https://www.instagram.com/") return new Response(INSTAGRAM_HOME, { status: 200 })

      if (url === "https://www.instagram.com/api/graphql") {
        return new Response(JSON.stringify({ data: {} }), { status: 200 })
      }

      if (url.startsWith("https://www.instagram.com/reel/Cxample123/")) {
        return new Response(page, { status: 200 })
      }

      return new Response("not found", { status: 404 })
    }
    const resolver = new MediaResolver(bridge)
    const info = await resolver.resolve("https://www.instagram.com/reel/Cxample123/")

    expect(info.title).toBe("Bad &#xFFFFFF; title")
    expect(info.formats[0]?.url).toBe("https://scontent.cdninstagram.example/v/meta.mp4?a=1&b=2")
    resolver.free()
  })

  it("ignores misleading Facebook keys and invalid entities", async () => {
    const page =
      '<html><head><meta property="og:title" content="Bad &#99999999; &#xD800; title"></head><body><p>browser_native_hd_url is a label</p><script>{"image_url":"https://video.xx.fbcdn.example/wrong.mp4","browser_native_hd_url":"https://video.xx.fbcdn.example/hd.mp4"}</script></body></html>'
    const bridge = async () => new Response(page, { status: 200 })
    const resolver = new MediaResolver(bridge)
    const info = await resolver.resolve("https://www.facebook.com/watch/?v=10153231379946729")

    expect(info.title).toBe("Bad &#99999999; &#xD800; title")
    expect(info.formats.map((format) => format.url)).toEqual([
      "https://video.xx.fbcdn.example/hd.mp4",
    ])
    resolver.free()
  })
})
