import type { PdfImageTask } from "./recompress-images"
import type { RecompressWorkerRequest, RecompressWorkerResponse } from "./recompress-images-worker"

export type RecompressImagesWorkerResult =
  | {
      readonly ok: true
      readonly bytes: Uint8Array<ArrayBuffer> | null
      readonly recompressed: number
    }
  | { readonly ok: false; readonly message: string }

interface PendingRequest {
  readonly resolve: (response: RecompressWorkerResponse) => void
  readonly reject: (reason: string) => void
}

interface WorkerSlot {
  readonly worker: Worker
  readonly pending: Map<number, PendingRequest>
  active: number
  dead: boolean
}

const slots: Array<WorkerSlot> = []
let nextId = 1
let nextJobId = 1

const maxWorkers = () => {
  if (typeof navigator === "undefined") {
    return 1
  }

  return Math.max(1, Math.min(4, navigator.hardwareConcurrency ?? 2))
}

const removeSlot = (slot: WorkerSlot, message: string) => {
  if (slot.dead) {
    return
  }

  slot.dead = true

  const index = slots.indexOf(slot)

  if (index >= 0) {
    slots.splice(index, 1)
  }

  for (const request of slot.pending.values()) {
    request.reject(message)
  }

  slot.pending.clear()
  slot.active = 0
  slot.worker.terminate()
}

const createSlot = (): WorkerSlot => {
  const worker = new Worker(new URL("./recompress-images-worker.ts", import.meta.url), {
    type: "module",
  })
  const slot: WorkerSlot = {
    worker,
    pending: new Map(),
    active: 0,
    dead: false,
  }

  worker.onmessage = ({ data }: MessageEvent<RecompressWorkerResponse>) => {
    const request = slot.pending.get(data.id)

    if (!request) {
      return
    }

    slot.pending.delete(data.id)
    slot.active = Math.max(0, slot.active - 1)
    request.resolve(data)
  }

  worker.onerror = ({ message }) => {
    removeSlot(slot, message || "The PDF compression worker could not start.")
  }

  worker.onmessageerror = () => {
    removeSlot(slot, "The PDF compression worker returned an unreadable message.")
  }

  slots.push(slot)

  return slot
}

const ensureSlots = (count: number): ReadonlyArray<WorkerSlot> => {
  while (slots.length < count) {
    createSlot()
  }

  return slots.slice(0, count)
}

const pickCoordinatorSlot = (limit: number): WorkerSlot => {
  let best: WorkerSlot | undefined

  for (const slot of slots) {
    if (!best || slot.active < best.active) {
      best = slot
    }
  }

  if (best && (best.active === 0 || slots.length >= limit)) {
    return best
  }

  return createSlot()
}

const sendRequest = (
  slot: WorkerSlot,
  request: Exclude<RecompressWorkerRequest, { type: "warmup" | "cancel" }>,
  transfer: Transferable[],
): Promise<RecompressWorkerResponse> =>
  new Promise((resolve, reject) => {
    if (slot.dead) {
      reject("The PDF compression worker stopped unexpectedly.")

      return
    }

    slot.pending.set(request.id, { resolve, reject })
    slot.active += 1

    try {
      slot.worker.postMessage(request, transfer)
    } catch (cause) {
      slot.pending.delete(request.id)
      slot.active = Math.max(0, slot.active - 1)
      reject(cause instanceof Error ? cause.message : "Could not send work to the PDF worker.")
    }
  })

const taskTransferables = (task: PdfImageTask): Transferable[] => {
  const buffers: Transferable[] = [task.contents.buffer]

  if (task.palette) {
    buffers.push(task.palette.lookup.buffer)
  }

  return buffers
}

const runTasksInPool = async (
  tasks: ReadonlyArray<PdfImageTask>,
  limit: number,
): Promise<ReadonlyArray<ArrayBuffer | null>> => {
  const workerCount = Math.min(limit, tasks.length)
  const workers = ensureSlots(workerCount)
  const results: Array<ArrayBuffer | null> = Array.from({ length: tasks.length }, () => null)
  let nextIndex = 0

  await Promise.all(
    workers.map(async (slot) => {
      while (nextIndex < tasks.length) {
        const current = nextIndex

        nextIndex += 1

        const task = tasks[current]!
        const id = nextId

        nextId += 1

        try {
          const response = await sendRequest(
            slot,
            { type: "encode-task", id, task },
            taskTransferables(task),
          )

          if (response.type === "task-result") {
            results[current] = response.encoded
          }
        } catch {
          results[current] = null
        }
      }
    }),
  )

  return results
}

/**
 * Warms the first recompression worker and its JPEG codecs while the user
 * inspects options, removing WASM startup from the first compression run.
 */
export const preloadPdfImageRecompressor = (): void => {
  if (typeof Worker === "undefined") {
    return
  }

  try {
    const slot = slots[0] ?? createSlot()

    slot.worker.postMessage({ type: "warmup" } satisfies RecompressWorkerRequest)
  } catch {
    // Ignore warmup failures; compression falls back to qpdf if needed.
  }
}

export const recompressPdfImagesInWorker = async (
  bytes: Uint8Array<ArrayBuffer>,
  quality: number,
): Promise<RecompressImagesWorkerResult> => {
  const limit = maxWorkers()
  const source =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
      ? bytes
      : (bytes.slice() as Uint8Array<ArrayBuffer>)
  let coordinator: WorkerSlot

  try {
    coordinator = pickCoordinatorSlot(limit)
  } catch (cause) {
    return {
      ok: false,
      message:
        cause instanceof Error ? cause.message : "Could not start the PDF compression worker.",
    }
  }

  const jobId = nextJobId
  const extractId = nextId

  nextJobId += 1
  nextId += 1

  let holdingSession = false

  try {
    const first = await sendRequest(
      coordinator,
      {
        type: "extract",
        id: extractId,
        jobId,
        bytes: source.buffer,
        quality,
        allowSplit: limit > 1,
      },
      [source.buffer],
    )

    if (first.type === "done") {
      return {
        ok: true,
        bytes: first.bytes ? new Uint8Array(first.bytes) : null,
        recompressed: first.recompressed,
      }
    }

    if (first.type === "error") {
      return { ok: false, message: first.message }
    }

    if (first.type !== "tasks") {
      return { ok: false, message: "Unexpected response from the PDF compression worker." }
    }

    holdingSession = true

    const encoded = await runTasksInPool(first.tasks, limit)
    const applyId = nextId

    nextId += 1

    const transfer = encoded.filter((buffer): buffer is ArrayBuffer => buffer !== null)

    holdingSession = false

    const applied = await sendRequest(
      coordinator,
      { type: "apply", id: applyId, jobId, encoded },
      transfer,
    )

    if (applied.type === "done") {
      return {
        ok: true,
        bytes: applied.bytes ? new Uint8Array(applied.bytes) : null,
        recompressed: applied.recompressed,
      }
    }

    return {
      ok: false,
      message:
        applied.type === "error"
          ? applied.message
          : "Unexpected response from the PDF compression worker.",
    }
  } catch (cause) {
    if (holdingSession && !coordinator.dead) {
      try {
        coordinator.worker.postMessage({ type: "cancel", jobId } satisfies RecompressWorkerRequest)
      } catch {
        // Ignore cleanup failures.
      }
    }

    return {
      ok: false,
      message:
        typeof cause === "string"
          ? cause
          : cause instanceof Error
            ? cause.message
            : "Could not recompress the PDF images.",
    }
  }
}
