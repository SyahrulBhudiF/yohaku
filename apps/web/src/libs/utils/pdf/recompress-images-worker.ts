import {
  openPdfImageRecompression,
  recompressImageTask,
  type PdfImageRecompressionSession,
  type PdfImageTask,
} from "./recompress-images"

export type RecompressWorkerRequest =
  | { readonly type: "warmup" }
  | {
      readonly type: "extract"
      readonly id: number
      readonly jobId: number
      readonly bytes: ArrayBuffer
      readonly quality: number
      readonly allowSplit: boolean
    }
  | {
      readonly type: "encode-task"
      readonly id: number
      readonly task: PdfImageTask
    }
  | {
      readonly type: "apply"
      readonly id: number
      readonly jobId: number
      readonly encoded: ReadonlyArray<ArrayBuffer | null>
    }
  | {
      readonly type: "cancel"
      readonly jobId: number
    }

export type RecompressWorkerResponse =
  | {
      readonly type: "done"
      readonly id: number
      readonly ok: true
      readonly bytes: ArrayBuffer | null
      readonly recompressed: number
    }
  | {
      readonly type: "tasks"
      readonly id: number
      readonly tasks: ReadonlyArray<PdfImageTask>
    }
  | {
      readonly type: "task-result"
      readonly id: number
      readonly encoded: ArrayBuffer | null
    }
  | {
      readonly type: "error"
      readonly id: number
      readonly message: string
    }

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<RecompressWorkerRequest>) => void) | null
  postMessage: (message: RecompressWorkerResponse, transfer?: Transferable[]) => void
}

const sessions = new Map<number, PdfImageRecompressionSession["apply"]>()
let warmed = false

const warmupCodecs = async () => {
  if (warmed) {
    return
  }

  warmed = true
  await Promise.all([
    import("@jsquash/jpeg/decode").then((codec) => codec.init()),
    import("@jsquash/jpeg/encode").then((codec) => codec.init()),
  ]).catch(() => {
    warmed = false
  })
}

const collectTaskBuffers = (tasks: ReadonlyArray<PdfImageTask>): Transferable[] => {
  const buffers = new Set<ArrayBuffer>()

  for (const task of tasks) {
    buffers.add(task.contents.buffer)

    if (task.palette) {
      buffers.add(task.palette.lookup.buffer)
    }
  }

  return [...buffers]
}

const handle = async (data: RecompressWorkerRequest) => {
  if (data.type === "warmup") {
    await warmupCodecs()

    return
  }

  if (data.type === "cancel") {
    sessions.delete(data.jobId)

    return
  }

  if (data.type === "extract") {
    try {
      const session = await openPdfImageRecompression(new Uint8Array(data.bytes), data.quality)

      if (!session) {
        scope.postMessage({ type: "done", id: data.id, ok: true, bytes: null, recompressed: 0 })

        return
      }

      if (data.allowSplit && session.tasks.length > 1) {
        sessions.set(data.jobId, session.apply)
        scope.postMessage(
          { type: "tasks", id: data.id, tasks: session.tasks },
          collectTaskBuffers(session.tasks),
        )

        return
      }

      const encoded: Array<Uint8Array<ArrayBuffer> | null> = []

      for (const task of session.tasks) {
        encoded.push(await recompressImageTask(task))
      }

      const result = await session.apply(encoded)

      if (result.recompressed === 0) {
        scope.postMessage({ type: "done", id: data.id, ok: true, bytes: null, recompressed: 0 })

        return
      }

      const buffer = result.bytes.buffer

      scope.postMessage(
        { type: "done", id: data.id, ok: true, bytes: buffer, recompressed: result.recompressed },
        [buffer],
      )
    } catch (cause) {
      sessions.delete(data.jobId)
      scope.postMessage({
        type: "error",
        id: data.id,
        message: cause instanceof Error ? cause.message : "Could not recompress the PDF images.",
      })
    }

    return
  }

  if (data.type === "encode-task") {
    try {
      const encoded = await recompressImageTask(data.task)

      if (!encoded) {
        scope.postMessage({ type: "task-result", id: data.id, encoded: null })

        return
      }

      const buffer = encoded.buffer

      scope.postMessage({ type: "task-result", id: data.id, encoded: buffer }, [buffer])
    } catch {
      scope.postMessage({ type: "task-result", id: data.id, encoded: null })
    }

    return
  }

  if (data.type === "apply") {
    const apply = sessions.get(data.jobId)

    sessions.delete(data.jobId)

    if (!apply) {
      scope.postMessage({
        type: "error",
        id: data.id,
        message: "The PDF recompression session expired.",
      })

      return
    }

    try {
      const arrays = data.encoded.map((buffer) => (buffer ? new Uint8Array(buffer) : null))
      const result = await apply(arrays)

      if (result.recompressed === 0) {
        scope.postMessage({ type: "done", id: data.id, ok: true, bytes: null, recompressed: 0 })

        return
      }

      const buffer = result.bytes.buffer

      scope.postMessage(
        { type: "done", id: data.id, ok: true, bytes: buffer, recompressed: result.recompressed },
        [buffer],
      )
    } catch (cause) {
      scope.postMessage({
        type: "error",
        id: data.id,
        message: cause instanceof Error ? cause.message : "Could not save the recompressed PDF.",
      })
    }
  }
}

let queue = Promise.resolve()

scope.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data))
}
