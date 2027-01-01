import { readFileSync } from "node:fs"

import { test } from "vitest"

import { MediaResolver, initSync } from "@/libs/wasm/social-media-core/social_media_core.js"

const wasmPath = new URL(
  "../../../src/libs/wasm/social-media-core/social_media_core_bg.wasm",
  import.meta.url,
)

initSync({ module: readFileSync(wasmPath) })

const runOptions = { time: 500, warmupTime: 0, warmupIterations: 1, iterations: 3 }
const result = (name: string) => ({ writeResult: `.amp/in/bench-social-media-${name}.json` })

const response = (body: string, status = 200) => ({
  status,
  ok: status < 400,
  headers: { get: () => null },
  text: async () => body,
})

const INSTAGRAM_HOME =
  '<html><script>{"csrf_token":"CSRF","LSD",[],{"token":"LSDTOKEN"},"IG_USER_EIMU":"129477"}</script></html>'

const FACEBOOK_METADATA = String.raw`<html><head><title>2.8M views · 1.3K reactions | How to share with just friends. | Facebook</title><meta property="og:title" content="2.8M views &#xb7; 1.3K reactions | How to share with just friends. | Facebook" /><meta property="og:description" content="How to share with just friends." /></head><body></body></html>`

const FACEBOOK_PAGE = String.raw`<html><head><title>2.8M views · 1.3K reactions | How to share with just friends. | Facebook</title><meta property="og:title" content="2.8M views &#xb7; 1.3K reactions | How to share with just friends. | Facebook" /><meta property="og:description" content="How to share with just friends." /></head><body><script type="application/json" data-sjs>{"require":[["ScheduledServerJS","handle",null,[{"videoDeliveryLegacyFields":{"playable_duration_in_ms":74304,"browser_native_sd_url":"https:\/\/video.xx.fbcdn.net\/sd.mp4?_nc_cat=1\u00253D","browser_native_hd_url":"https:\/\/video.xx.fbcdn.net\/hd.mp4?bitrate=2000000"}}]]]}</script></body></html>`

const FACEBOOK_EMBED = String.raw`<script>{"hd_src":"https:\/\/video.xx.fbcdn.net\/embed-hd.mp4?bitrate=900000","sd_src":"https:\/\/video.xx.fbcdn.net\/embed-sd.mp4?bitrate=400000"}</script>`

const LARGE_FACEBOOK_PAGE = FACEBOOK_PAGE.replace(
  "<body>",
  `<body>${Array.from(
    { length: 3000 },
    (_, index) =>
      `<div class="feed_story" data-index="${index}">Story ${index} · public video metadata placeholder</div>`,
  ).join("")}`,
)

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

const INSTAGRAM_LEGACY_GRAPHQL = JSON.stringify({
  data: {
    xdt_shortcode_media: {
      is_video: true,
      video_url: "https://scontent.cdninstagram.example/v/legacy.mp4",
      dimensions: { width: 1080, height: 1920 },
      video_duration: 21.25,
      owner: { username: "legacycreator" },
      edge_media_to_caption: { edges: [{ node: { text: "Legacy caption" } }] },
      dash_info: {
        video_dash_manifest:
          '<MPD><Period><AdaptationSet contentType="video"><Representation mimeType="video/mp4" codecs="avc1.4D401F" bandwidth="2500000" width="1080" height="1920" frameRate="30"><BaseURL>https://scontent.cdninstagram.example/v/legacy-dash.mp4</BaseURL></Representation></AdaptationSet></Period></MPD>',
      },
    },
  },
})

const INSTAGRAM_CAROUSEL_GRAPHQL = JSON.stringify({
  data: {
    xdt_api__v1__media__shortcode__web_info: {
      items: [
        {
          media_type: 8,
          code: "Carousel123",
          user: { username: "carouselcreator" },
          carousel_media: [
            { media_type: 1 },
            {
              media_type: 2,
              video_versions: [
                {
                  url: "https://scontent.cdninstagram.example/v/carousel.mp4",
                  width: 640,
                  height: 1136,
                },
              ],
            },
          ],
        },
      ],
    },
  },
})

const INSTAGRAM_PAGE = `<html><head><meta property="og:title" content="Creator on Instagram: Sample reel" /><meta property="og:description" content="Sample caption" /><meta property="og:video:url" content="https://scontent.cdninstagram.example/v/page.mp4?a=1&amp;b=2" /></head><body><script>{"owner":{"username":"creator"},"dimensions":{"width":720,"height":1280}}</script></body></html>`

const facebookResolver = (page: string, embed = page) =>
  new MediaResolver(async (url) => response(url.includes("/video/embed") ? embed : page))

const instagramResolver = (options: { readonly graphql: string; readonly page?: string }) =>
  new MediaResolver(async (url) => {
    if (url === "https://www.instagram.com/") return response(INSTAGRAM_HOME)

    if (url === "https://www.instagram.com/api/graphql") return response(options.graphql)

    if (url.startsWith("https://www.instagram.com/reel/Cxample123/")) {
      return response(options.page ?? "not found", options.page ? 200 : 404)
    }

    return response("not found", 404)
  })

test("parses Facebook video fixtures", { timeout: 120_000 }, async ({ bench }) => {
  const page = facebookResolver(FACEBOOK_PAGE)
  const embed = facebookResolver(FACEBOOK_METADATA, FACEBOOK_EMBED)
  const large = facebookResolver(LARGE_FACEBOOK_PAGE)

  try {
    await bench.compare(
      bench("Facebook page · meta + progressive MP4", result("facebook-page"), () =>
        page.resolve("https://www.facebook.com/facebook/videos/10153231379946729/"),
      ),
      bench("Facebook page + embed fallback", result("facebook-embed"), () =>
        embed.resolve("https://www.facebook.com/facebook/videos/10153231379946729/"),
      ),
      bench("Facebook large page · 274 KB", result("facebook-large"), () =>
        large.resolve("https://www.facebook.com/facebook/videos/10153231379946729/"),
      ),
      runOptions,
    )
  } finally {
    page.free()
    embed.free()
    large.free()
  }
})

test("parses Instagram parser fixtures", { timeout: 120_000 }, async ({ bench }) => {
  const graphql = instagramResolver({ graphql: INSTAGRAM_GRAPHQL })
  const legacy = instagramResolver({ graphql: INSTAGRAM_LEGACY_GRAPHQL })
  const carousel = instagramResolver({ graphql: INSTAGRAM_CAROUSEL_GRAPHQL })
  const page = instagramResolver({ graphql: JSON.stringify({ data: {} }), page: INSTAGRAM_PAGE })

  try {
    await bench.compare(
      bench("Instagram GraphQL · current web_info + DASH", result("instagram-graphql"), () =>
        graphql.resolve("https://www.instagram.com/reel/Cxample123/"),
      ),
      bench("Instagram GraphQL · legacy shortcode media", result("instagram-legacy"), () =>
        legacy.resolve("https://www.instagram.com/reel/Cxample123/"),
      ),
      bench("Instagram GraphQL · carousel video", result("instagram-carousel"), () =>
        carousel.resolve("https://www.instagram.com/reel/Cxample123/"),
      ),
      bench("Instagram page HTML · og:video:url fallback", result("instagram-page"), () =>
        page.resolve("https://www.instagram.com/reel/Cxample123/"),
      ),
      runOptions,
    )
  } finally {
    graphql.free()
    legacy.free()
    carousel.free()
    page.free()
  }
})
