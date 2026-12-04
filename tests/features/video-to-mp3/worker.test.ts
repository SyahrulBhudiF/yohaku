import { readFile } from "node:fs/promises"

import { ALL_FORMATS, BlobSource, EncodedPacketSink, Input, Mp3InputFormat } from "mediabunny"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { convertVideoToMp3 } from "@/features/video-to-mp3/process"
import { loadInlineWorker } from "../../support/inline-worker"

// The tone fixture remuxes the tiny VP8 video with 0.5s of 440 Hz mono 48 kHz PCM.
const toneVideo = new URL("./color-frames-with-tone.mkv", import.meta.url)
const silentVideo = new URL("../../support/fixtures/color-frames.webm", import.meta.url)

beforeAll(async () => {
  // The worker entry only installs a message handler; it has no module exports.
  const workerEntry = "@/features/video-to-mp3/worker"
  const InlineWorker = await loadInlineWorker(() => import(workerEntry))

  vi.stubGlobal(
    "Worker",
    class extends InlineWorker {
      constructor() {
        super()
        // The feature reuses this instance. Leave the encoder free to launch its
        // *real* LAME WASM worker using node:worker_threads, not our transport.
        vi.unstubAllGlobals()
      }
    },
  )
})

afterAll(() => vi.unstubAllGlobals())

describe("convertVideoToMp3 with the real worker handler", () => {
  it("extracts the PCM track of a video into a 192 kbps MP3 with matching download metadata", async () => {
    const file = new File([await readFile(toneVideo)], "clip.with-tone.mkv", {
      type: "video/x-matroska",
    })
    const progress: number[] = []
    const { blob, fileName, inputBytes, outputBytes } = await convertVideoToMp3(file, (value) =>
      progress.push(value),
    )

    expect({ fileName, inputBytes, outputBytes, mime: blob.type }).toEqual({
      fileName: "clip.with-tone.mp3",
      inputBytes: file.size,
      outputBytes: blob.size,
      mime: "audio/mpeg",
    })

    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })

    try {
      expect(await input.getFormat()).toBeInstanceOf(Mp3InputFormat)
      expect(await input.getVideoTracks()).toEqual([])
      expect(await input.getAudioTracks()).toHaveLength(1)

      const track = await input.getPrimaryAudioTrack()

      expect(track).not.toBeNull()
      expect(await track!.getCodec()).toBe("mp3")
      expect(await track!.getSampleRate()).toBe(48_000)
      expect(await track!.getNumberOfChannels()).toBe(1)

      // MPEG-1 Layer III has 1,152 samples per frame. Walk every packet rather
      // than just looking for a sync word; at 192 kbps / 48 kHz each is 576 bytes.
      const packets = new EncodedPacketSink(track!)
      let frameCount = 0

      for await (const packet of packets.packets()) {
        expect(packet.data.byteLength).toBe(576)
        expect(packet.data[0]).toBe(0xff)
        expect(packet.data[1]! & 0xfe).toBe(0xfa)
        frameCount += 1
      }

      // Allow actual MP3 encoder delay and final-frame padding.
      expect((frameCount * 1_152) / 48_000).toBeGreaterThanOrEqual(0.5)
      expect((frameCount * 1_152) / 48_000).toBeLessThan(0.57)
    } finally {
      input.dispose()
    }

    expect(progress.length).toBeGreaterThan(2)
    expect(progress[0]).toBe(0)
    expect(progress.at(-1)).toBe(1)
    expect(progress).toEqual([...new Set(progress)].sort((left, right) => left - right))
  })

  it("rejects a demuxable video with no audio track without reporting progress", async () => {
    const file = new File([await readFile(silentVideo)], "silent.webm", { type: "video/webm" })
    const progress = vi.fn<(value: number) => void>()

    await expect(convertVideoToMp3(file, progress)).rejects.toMatchObject({
      _tag: "VideoToMp3Error",
      message: "This file has no audio track to convert.",
    })
    expect(progress).not.toHaveBeenCalled()
  })
})
