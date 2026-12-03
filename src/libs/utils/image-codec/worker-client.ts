import { ImageProcessingError } from "@/infrastructure/errors/image"
import type { ImageFormat, VectorPreset } from "@/libs/schemas/image"
import type { ResizeOptions } from "@/libs/utils/image-resize"
import type {
  EncodeResponse,
  FaviconResponse,
  MeasureResponse,
  ResizeResponse,
  TraceResponse,
  TranscodeResponse,
  WorkerRequest,
  WorkerResponse,
} from "./protocol"

type Resolve = (response: WorkerResponse) => void
type Reject = (error: Error) => void
type JobRequest = Exclude<WorkerRequest, { type: "preload" }>

interface QueuedJob {
  readonly request: JobRequest
  readonly transfer: Transferable[]
  readonly resolve: Resolve
  readonly reject: Reject
}

interface WorkerSlot {
  readonly worker: Worker
  readonly queue: Array<QueuedJob>
  active: number
  busy: boolean
}

interface PendingRequest {
  readonly resolve: Resolve
  readonly reject: Reject
  readonly slot: WorkerSlot
}

let nextId = 1
const pending = new Map<number, PendingRequest>()
const slots: Array<WorkerSlot> = []
const preloaded = new Set<ImageFormat>()

const maxWorkers = () => {
  if (typeof navigator === "undefined") {
    return 1
  }

  return Math.max(1, Math.min(4, navigator.hardwareConcurrency ?? 2))
}

/** Number of codec workers used for batch encoding. */
export const imageWorkerLimit = (): number => maxWorkers()

const failSlot = (slot: WorkerSlot, message: string) => {
  const index = slots.indexOf(slot)

  if (index >= 0) {
    slots.splice(index, 1)
  }

  slot.worker.terminate()

  for (const [id, request] of pending) {
    if (request.slot !== slot) {
      continue
    }

    pending.delete(id)
    request.reject(new ImageProcessingError({ message }))
  }

  for (const job of slot.queue.splice(0)) {
    job.reject(new ImageProcessingError({ message }))
  }

  slot.active = 0
  slot.busy = false
}

const drain = (slot: WorkerSlot) => {
  if (slot.busy) {
    return
  }

  const job = slot.queue.shift()

  if (!job) {
    return
  }

  slot.busy = true
  pending.set(job.request.id, { resolve: job.resolve, reject: job.reject, slot })

  try {
    slot.worker.postMessage(job.request, job.transfer)
  } catch (cause) {
    pending.delete(job.request.id)
    slot.active = Math.max(0, slot.active - 1)
    slot.busy = false
    job.reject(
      cause instanceof ImageProcessingError
        ? cause
        : new ImageProcessingError({ message: "Could not reach the image codec worker." }),
    )
    drain(slot)
  }
}

const createSlot = (): WorkerSlot => {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
  const slot: WorkerSlot = { worker, active: 0, busy: false, queue: [] }

  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const request = pending.get(response.id)

    if (!request) {
      return
    }

    pending.delete(response.id)
    slot.active = Math.max(0, slot.active - 1)
    slot.busy = false
    request.resolve(response)
    drain(slot)
  }

  worker.onerror = ({ message }) => {
    failSlot(slot, message || "The image codec worker could not start.")
  }

  worker.onmessageerror = () => {
    failSlot(slot, "The image codec worker returned an unreadable message.")
  }

  slots.push(slot)

  for (const format of preloaded) {
    worker.postMessage({ type: "preload", format } satisfies WorkerRequest)
  }

  return slot
}

const acquireSlot = (): WorkerSlot => {
  const idle = slots.find((slot) => !slot.busy && slot.queue.length === 0)

  if (idle) {
    return idle
  }

  if (slots.length < maxWorkers()) {
    return createSlot()
  }

  return slots.reduce((least, slot) => (slot.active < least.active ? slot : least), slots[0]!)
}

const post = (request: JobRequest, transfer: Transferable[], resolve: Resolve, reject: Reject) => {
  const slot = acquireSlot()

  slot.active++
  slot.queue.push({ request, transfer, resolve, reject })
  drain(slot)
}

export const transcodeInWorker = (
  bytes: Uint8Array,
  format: ImageFormat,
  quality: number,
  maxSide?: number,
  preview?: boolean,
): Promise<TranscodeResponse> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    const request: JobRequest = {
      type: "transcode",
      id,
      bytes,
      format,
      quality,
      ...(maxSide === undefined ? {} : { maxSide }),
      ...(preview ? { preview: true } : {}),
    }

    post(
      request,
      [bytes.buffer],
      (response) => {
        if (response.type === "transcode") {
          resolve(response)
        } else {
          reject(
            new ImageProcessingError({
              message: "The image codec worker returned an unexpected response.",
            }),
          )
        }
      },
      reject,
    )
  })

export const encodeInWorker = (
  image: ImageData,
  format: ImageFormat,
  quality: number,
): Promise<EncodeResponse> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    // Transfer the caller's buffer when possible. The worker owns the pixels
    // after this call, so callers must not reuse the ImageData.
    const source = image.data
    const data =
      source.buffer instanceof ArrayBuffer
        ? (source as Uint8ClampedArray<ArrayBuffer>)
        : new Uint8ClampedArray(source)
    const request: JobRequest = {
      type: "encode",
      id,
      data,
      width: image.width,
      height: image.height,
      format,
      quality,
    }

    post(
      request,
      [data.buffer],
      (response) => {
        if (response.type === "encode") {
          resolve(response)
        } else {
          reject(
            new ImageProcessingError({
              message: "The image codec worker returned an unexpected response.",
            }),
          )
        }
      },
      reject,
    )
  })

export const resizeInWorker = (
  bytes: Uint8Array,
  options: ResizeOptions,
  format: ImageFormat,
  quality: number,
): Promise<ResizeResponse> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    const request: JobRequest = { type: "resize", id, bytes, options, format, quality }

    post(
      request,
      [bytes.buffer],
      (response) => {
        if (response.type === "resize") {
          resolve(response)
        } else {
          reject(
            new ImageProcessingError({
              message: "The image codec worker returned an unexpected response.",
            }),
          )
        }
      },
      reject,
    )
  })

export const measureInWorker = (bytes: Uint8Array): Promise<MeasureResponse> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    const request: JobRequest = { type: "measure", id, bytes }

    post(
      request,
      [bytes.buffer],
      (response) => {
        if (response.type === "measure") {
          resolve(response)
        } else {
          reject(
            new ImageProcessingError({
              message: "The image codec worker returned an unexpected response.",
            }),
          )
        }
      },
      reject,
    )
  })

export const faviconsInWorker = (
  bytes: Uint8Array,
  sizes: ReadonlyArray<number>,
): Promise<FaviconResponse> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    const request: JobRequest = { type: "favicon", id, bytes, sizes }

    post(
      request,
      [bytes.buffer],
      (response) => {
        if (response.type === "favicon") {
          resolve(response)
        } else {
          reject(
            new ImageProcessingError({
              message: "The image codec worker returned an unexpected response.",
            }),
          )
        }
      },
      reject,
    )
  })

export const traceInWorker = (file: File, preset: VectorPreset): Promise<TraceResponse> =>
  new Promise((resolve, reject) => {
    post(
      { type: "trace", id: nextId++, file, preset },
      [],
      (response) => {
        if (response.type === "trace") {
          resolve(response)
        } else {
          reject(new ImageProcessingError({ message: "Unexpected SVG tracing response." }))
        }
      },
      reject,
    )
  })

/** Warm the worker's encoder for a format the user is about to convert to. */
export const preloadImageCodec = (format: ImageFormat): void => {
  if (typeof Worker === "undefined") {
    return
  }

  preloaded.add(format)

  if (slots.length === 0) {
    createSlot()
  }

  for (const slot of slots) {
    slot.worker.postMessage({ type: "preload", format } satisfies WorkerRequest)
  }
}
