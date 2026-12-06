import type { ExcelOrientation, ExcelPageSize } from "@/libs/schemas/excel"

interface PendingRequest {
  readonly resolve: (bytes: ArrayBuffer) => void
  readonly reject: (message: string) => void
}

type WorkerResponse =
  | { readonly type: "ready" }
  | {
      readonly type: "result"
      readonly id: number
      readonly ok: true
      readonly bytes: ArrayBuffer
    }
  | {
      readonly type: "result"
      readonly id: number
      readonly ok: false
      readonly message: string
    }

const slots: Array<{ worker: Worker; pending: Map<number, PendingRequest> } | undefined> = []
let nextId = 1

const getSlot = (index: number) => {
  const existing = slots[index]

  if (existing) return existing

  const instance = new Worker(new URL("./xlsx-pdf-worker.ts", import.meta.url), {
    type: "module",
  })
  const pending = new Map<number, PendingRequest>()
  const slot = { worker: instance, pending }

  const failAll = (message: string) => {
    for (const request of pending.values()) request.reject(message)

    pending.clear()
    instance.terminate()

    if (slots[index] === slot) slots[index] = undefined
  }

  instance.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    if (data.type === "ready") {
      return
    }

    const request = pending.get(data.id)

    if (!request) {
      return
    }

    pending.delete(data.id)

    if (data.ok) {
      request.resolve(data.bytes)
    } else {
      request.reject(data.message)
    }
  }

  instance.onerror = ({ message }) => {
    failAll(message || "The Excel-to-PDF worker could not start.")
  }

  instance.onmessageerror = () => {
    failAll("The Excel-to-PDF worker returned an unreadable message.")
  }

  slots[index] = slot

  return slot
}

export const getXlsxPdfWorker = () => getSlot(0).worker

export const convertXlsxInWorker = (
  bytes: Uint8Array,
  pageSize: ExcelPageSize,
  orientation: ExcelOrientation,
): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const id = nextId
    const data =
      bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? (bytes as Uint8Array<ArrayBuffer>)
        : bytes.slice()

    try {
      const slot = getSlot((slots[0]?.pending.size ?? 0) > (slots[1]?.pending.size ?? 0) ? 1 : 0)

      nextId += 1
      slot.pending.set(id, { resolve, reject })

      try {
        slot.worker.postMessage(
          { type: "convert", id, bytes: data.buffer, pageSize, orientation },
          [data.buffer],
        )
      } catch (cause) {
        slot.pending.delete(id)
        throw cause
      }
    } catch (cause) {
      reject(cause instanceof Error ? cause.message : "Could not start the Excel converter.")
    }
  })
