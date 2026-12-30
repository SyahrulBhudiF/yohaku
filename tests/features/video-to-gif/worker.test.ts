import { readFile } from "node:fs/promises"

import decodeWebp, { init } from "@jsquash/webp/decode"
import { decompressFrames, parseGIF } from "gifuct-js"
import { CustomVideoDecoder, type EncodedPacket, VideoSample, registerDecoder } from "mediabunny"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { convertVideoToGif } from "@/features/video-to-gif/process"
import { MAX_VIDEO_GIF_FRAMES } from "@/libs/schemas/video-gif"
import { createGifEncoder } from "@/libs/utils/gif-wasm"
import { initGifCore } from "../../support/gif-core"
import { loadInlineWorker } from "../../support/inline-worker"

// Real 32×16 VP8 keyframes at 8 fps: red, lime, blue, yellow, starting at PTS 1s.
const source = new URL("../../support/fixtures/color-frames.webm", import.meta.url)
const makeVideo = async () =>
  new File([await readFile(source)], "colors.vp8.webm", { type: "video/webm" })
const settings = { startSeconds: 0.25, endSeconds: 1.5, fps: 8, width: 240 }

// Supply a software decoder at the WebCodecs boundary. A VP8 keyframe is also
// the payload of a lossy WebP image, so this decodes the actual demuxed bytes.
class IntraVp8Decoder extends CustomVideoDecoder {
  static override supports(codec: string) {
    return codec === "vp8"
  }

  init() {}
  close() {}
  flush() {}

  async decode(packet: EncodedPacket) {
    const webp = new Uint8Array(20 + packet.data.length + (packet.data.length % 2))
    const header = new DataView(webp.buffer)

    webp.set(Buffer.from("RIFF\0\0\0\0WEBPVP8 "))
    header.setUint32(4, webp.length - 8, true)
    header.setUint32(16, packet.data.length, true)
    webp.set(packet.data, 20)

    const image = await decodeWebp(webp.buffer)

    this.onSample(
      new VideoSample(image.data, {
        format: "RGBA",
        codedWidth: image.width,
        codedHeight: image.height,
        timestamp: packet.timestamp,
        duration: packet.duration,
      }),
    )
  }
}

// These canvas shims support only the fixture's solid, unrotated frames. The
// actual browser rasterizer is not exercised, but every color comes from VP8.
class SolidFrame {
  constructor(readonly data: Uint8Array) {}
  close() {}
}

class SolidCanvas {
  private readonly context = new SolidContext(this)

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  getContext() {
    return this.context
  }
}

class SolidContext {
  private color = new Uint8Array(4)

  constructor(readonly canvas: SolidCanvas) {}
  save() {}
  restore() {}
  translate() {}
  rotate() {}
  scale() {}
  clearRect() {
    this.color.fill(0)
  }

  drawImage(frame: SolidFrame) {
    this.color = frame.data.slice(0, 4)
  }

  getImageData(_x: number, _y: number, width: number, height: number) {
    const data = new Uint8ClampedArray(width * height * 4)

    for (let offset = 0; offset < data.length; offset += 4) data.set(this.color, offset)

    return { data, width, height }
  }
}

beforeAll(async () => {
  const Worker = await loadInlineWorker(() => import("@/features/video-to-gif/worker"))
  const wasm = await readFile(new URL(import.meta.resolve("@jsquash/webp/codec/dec/webp_dec.wasm")))

  vi.stubGlobal("Worker", Worker)
  vi.stubGlobal("VideoFrame", SolidFrame)
  vi.stubGlobal("OffscreenCanvas", SolidCanvas)
  vi.stubGlobal("OffscreenCanvasRenderingContext2D", SolidContext)
  vi.stubGlobal(
    "ImageData",
    class {
      constructor(
        readonly data: Uint8ClampedArray,
        readonly width: number,
        readonly height: number,
      ) {}
    },
  )
  initGifCore()
  await init(await WebAssembly.compile(wasm))
  registerDecoder(IntraVp8Decoder)
})

afterAll(() => vi.unstubAllGlobals())

describe("convertVideoToGif with the real worker handler", () => {
  it("exports the trimmed VP8 frames as a looping GIF with the requested size and timing", async () => {
    const file = await makeVideo()
    const progress: number[] = []
    const { blob, fileName, inputBytes, outputBytes } = await convertVideoToGif(
      file,
      settings,
      (value) => progress.push(value),
    )
    const bytes = await blob.arrayBuffer()
    const gif = parseGIF(bytes)
    const frames = decompressFrames(gif, true)

    expect({ fileName, inputBytes, outputBytes, mime: blob.type }).toEqual({
      fileName: "colors.vp8.gif",
      inputBytes: file.size,
      outputBytes: bytes.byteLength,
      mime: "image/gif",
    })
    expect(gif.header).toEqual({ signature: "GIF", version: "89a" })
    expect(gif.lsd).toMatchObject({ width: 240, height: 120 })
    expect(new Uint8Array(bytes).at(-1)).toBe(0x3b)
    const loop = gif.frames.find(
      (frame) => "application" in frame && frame.application.id === "NETSCAPE2.0",
    )

    expect(loop && "application" in loop && Array.from(loop.application.blocks)).toEqual([1, 0, 0])
    expect(frames.map(({ delay, dims }) => ({ delay, dims }))).toEqual([
      { delay: 130, dims: { width: 240, height: 120, left: 0, top: 0 } },
      { delay: 130, dims: { width: 240, height: 120, left: 0, top: 0 } },
    ])

    // The trim excludes the red and green frames. Allow loss from VP8 decoding,
    // but verify every decompressed pixel of the remaining blue/yellow frames.
    const expectedColors = [
      [0, 0, 255],
      [255, 255, 0],
    ]

    for (const [index, { patch }] of frames.entries()) {
      const color = expectedColors[index]!

      expect(patch).toHaveLength(240 * 120 * 4)
      expect(
        patch.every((value, offset) =>
          offset % 4 === 3 ? value === 255 : Math.abs(value - color[offset % 4]!) < 25,
        ),
      ).toBe(true)
    }

    expect(progress).toEqual([0.5, 1])
  })

  it("rejects frames and a second finish after finishing", async () => {
    const encoder = await createGifEncoder(16, 16)
    const frame = new Uint8Array(16 * 16 * 4).fill(255)

    encoder.writeFrame(frame, 100)
    expect(encoder.finish().length).toBeGreaterThan(20)
    expect(() => encoder.writeFrame(frame, 100)).toThrow(/already finished/)
    expect(() => encoder.finish()).toThrow(/already finished/)
    encoder.free()
  })

  it("rejects a trim starting at the track end without reporting progress", async () => {
    const progress = vi.fn<(value: number) => void>()
    const file = await makeVideo()

    await expect(
      convertVideoToGif(file, { ...settings, startSeconds: 0.5 }, progress),
    ).rejects.toMatchObject({
      _tag: "VideoToGifError",
      message:
        "The selected range is outside the video. Choose a start time before the video ends.",
    })
    expect(progress).not.toHaveBeenCalled()
  })

  it("rejects a trim reduced to one frame by the track end without reporting progress", async () => {
    const progress = vi.fn<(value: number) => void>()
    const file = await makeVideo()

    await expect(
      convertVideoToGif(file, { ...settings, startSeconds: 0.375 }, progress),
    ).rejects.toMatchObject({
      _tag: "VideoToGifError",
      message: `Choose a shorter clip or lower the frame rate; GIFs are limited to ${MAX_VIDEO_GIF_FRAMES} frames.`,
    })
    expect(progress).not.toHaveBeenCalled()
  })
})
