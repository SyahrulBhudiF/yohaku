export type RecompressImagesWorkerResult =
  | { readonly ok: true; readonly bytes: Uint8Array<ArrayBuffer>; readonly recompressed: number }
  | { readonly ok: false; readonly message: string }

interface PendingRequest {
  readonly resolve: (result: RecompressImagesWorkerResult) => void
}

type WorkerResponse =
  | {
      readonly id: number
      readonly ok: true
      readonly bytes: ArrayBuffer
      readonly recompressed: number
    }
  | { readonly id: number; readonly ok: false; readonly message: string }

const pending = new Map<number, PendingRequest>()
let worker: Worker | null = null
let nextId = 1

const failAll = (message: string) => {
  for (const request of pending.values()) {
    request.resolve({ ok: false, message })
  }

  pending.clear()
  worker?.terminate()
  worker = null
}

const getWorker = () => {
  if (worker) {
    return worker
  }

  const instance = new Worker(new URL("./recompress-images-worker.ts", import.meta.url), {
    type: "module",
  })

  instance.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const request = pending.get(data.id)

    if (!request) {
      return
    }

    pending.delete(data.id)
    request.resolve(
      data.ok
        ? { ok: true, bytes: new Uint8Array(data.bytes), recompressed: data.recompressed }
        : { ok: false, message: data.message },
    )
  }

  instance.onerror = ({ message }) => {
    failAll(message || "The PDF compression worker could not start.")
  }

  instance.onmessageerror = () => {
    failAll("The PDF compression worker returned an unreadable message.")
  }

  worker = instance

  return instance
}

export const recompressPdfImagesInWorker = (
  bytes: Uint8Array<ArrayBuffer>,
  quality: number,
): Promise<RecompressImagesWorkerResult> =>
  new Promise((resolve) => {
    const id = nextId
    const source =
      bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? bytes
        : (bytes.slice() as Uint8Array<ArrayBuffer>)

    nextId += 1
    pending.set(id, { resolve })

    try {
      getWorker().postMessage({ id, bytes: source.buffer, quality }, [source.buffer])
    } catch (cause) {
      pending.delete(id)
      resolve({
        ok: false,
        message:
          cause instanceof Error ? cause.message : "Could not start the PDF compression worker.",
      })
    }
  })
