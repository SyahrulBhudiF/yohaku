import { GIFEncoder, applyPalette, quantize } from "gifenc"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Request = { id: number }

class FakeWorker {
  static instances: FakeWorker[] = []
  static throwOnConstruction = false
  static throwOnSend = false
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: ((event: { message: string }) => void) | null = null
  onmessageerror: (() => void) | null = null
  requests: Request[] = []

  constructor() {
    if (FakeWorker.throwOnConstruction) throw new Error("construction failed")
    FakeWorker.instances.push(this)
  }

  postMessage(request: Request) {
    this.requests.push(request)
    if (FakeWorker.throwOnSend) throw new Error("send failed")
  }

  terminate() {}

  result(id: number, bytes: ArrayBuffer) {
    this.onmessage?.({ data: { id, type: "result", bytes } })
  }

  progress(id: number) {
    this.onmessage?.({ data: { id, type: "progress", progress: 0.5 } })
  }
}

const animatedGif = () => {
  const gif = GIFEncoder()

  for (let frame = 0; frame < 2; frame += 1) {
    const rgba = new Uint8Array([frame * 100, 0, 255, 255])
    const palette = quantize(rgba, 16)

    gif.writeFrame(applyPalette(rgba, palette), 1, 1, { palette, delay: 100 })
  }

  gif.finish()

  return Uint8Array.from(gif.bytes()).buffer
}

const cases = ["gif", "mp3", "word"] as const

describe.each(cases)("%s worker lifecycle", (kind) => {
  beforeEach(() => {
    vi.resetModules()
    FakeWorker.instances = []
    FakeWorker.throwOnConstruction = false
    FakeWorker.throwOnSend = false
    vi.stubGlobal("Worker", FakeWorker)
  })

  afterEach(() => vi.unstubAllGlobals())

  const setup = async () => {
    const progress = vi.fn<(value: number) => void>()
    const file = new File(["input"], kind === "word" ? "file.docx" : "clip.mp4", {
      type:
        kind === "word"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "video/mp4",
    })

    if (kind === "gif") {
      const { convertVideoToGif } = await import("@/features/video-to-gif/process")

      return {
        convert: () =>
          convertVideoToGif(
            file,
            { startSeconds: 0, endSeconds: 5, fps: 10, width: 360 },
            progress,
          ),
        progress,
        bytes: animatedGif(),
      }
    }

    if (kind === "mp3") {
      const { convertVideoToMp3 } = await import("@/features/video-to-mp3/process")

      return {
        convert: () => convertVideoToMp3(file, progress),
        progress,
        bytes: new Uint8Array([1, 2]).buffer,
      }
    }

    const { convertWordToPdf } = await import("@/features/word-to-pdf/process")

    return { convert: () => convertWordToPdf(file), progress, bytes: new Uint8Array([1, 2]).buffer }
  }

  it.each(["construction", "send"] as const)(
    "recovers after synchronous %s failure",
    async (failure) => {
      const { convert, progress, bytes } = await setup()

      FakeWorker.throwOnConstruction = failure === "construction"
      FakeWorker.throwOnSend = failure === "send"
      await expect(convert()).rejects.toBeDefined()
      const old = FakeWorker.instances[0]
      const failedId = old?.requests[0]?.id

      FakeWorker.throwOnConstruction = false
      FakeWorker.throwOnSend = false
      const recovered = convert()

      await vi.waitFor(() => {
        const request = FakeWorker.instances.at(-1)?.requests.at(-1)

        expect(request).toBeDefined()
        expect(request?.id).not.toBe(failedId)
      })
      const current = FakeWorker.instances.at(-1)!
      const id = current.requests.at(-1)!.id

      if (kind !== "word" && failedId !== undefined) {
        current.progress(failedId)
      }

      expect(progress).not.toHaveBeenCalled()
      current.result(id, bytes)
      await expect(recovered).resolves.toMatchObject({ outputBytes: bytes.byteLength })
    },
  )

  it("keeps an existing request running when another send fails", async () => {
    const { convert, bytes } = await setup()
    const first = convert()

    await vi.waitFor(() => expect(FakeWorker.instances[0]?.requests.length).toBe(1))
    const current = FakeWorker.instances[0]!

    FakeWorker.throwOnSend = true
    await expect(convert()).rejects.toBeDefined()
    FakeWorker.throwOnSend = false
    current.result(current.requests[0]!.id, bytes)
    await expect(first).resolves.toMatchObject({ outputBytes: bytes.byteLength })
  })

  it.each(["error", "messageerror"] as const)(
    "ignores stale %s events after a worker fails",
    async (event) => {
      const { convert, bytes } = await setup()
      const first = convert()
      const firstOutcome = first.then(
        () => "resolved",
        () => "rejected",
      )

      await vi.waitFor(() => expect(FakeWorker.instances[0]?.requests.length).toBe(1))
      const old = FakeWorker.instances[0]!

      if (event === "messageerror") old.onmessageerror?.()
      else old.onerror?.({ message: "worker failed" })
      expect(await firstOutcome).toBe("rejected")

      const second = convert()
      const secondOutcome = second.then(
        (result) => ({ result }),
        (error: unknown) => ({ error }),
      )

      await vi.waitFor(() => expect(FakeWorker.instances.length).toBe(2))
      const current = FakeWorker.instances[1]!

      await vi.waitFor(() => expect(current.requests.length).toBe(1))
      if (event === "messageerror") old.onmessageerror?.()
      else old.onerror?.({ message: "late error" })
      current.result(current.requests[0]!.id, bytes)
      expect(await secondOutcome).toMatchObject({ result: { outputBytes: bytes.byteLength } })
    },
  )
})
