import type { PdfFormInspection, PdfFormValues } from "@/libs/schemas/pdf"

type WorkerResult<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly message: string }

type Response =
  | { readonly id: number; readonly ok: true; readonly value: PdfFormInspection | ArrayBuffer }
  | { readonly id: number; readonly ok: false; readonly message: string }

let nextId = 1

const run = <A>(
  type: "inspect" | "fill",
  bytes: ArrayBuffer,
  values?: PdfFormValues,
): Promise<WorkerResult<A>> =>
  new Promise((resolve) => {
    let worker: Worker
    const id = nextId++
    let settled = false
    const finish = (result: WorkerResult<A>) => {
      if (settled) return
      settled = true
      worker.terminate()
      resolve(result)
    }

    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (data.id !== id) return

        if (data.ok) finish({ ok: true, value: data.value as A })
        else finish({ ok: false, message: data.message })
      }

      worker.onerror = ({ message }) =>
        finish({ ok: false, message: message || "The PDF worker failed." })

      worker.onmessageerror = () =>
        finish({ ok: false, message: "The PDF worker returned an unreadable message." })
      worker.postMessage(type === "inspect" ? { id, type, bytes } : { id, type, bytes, values }, [
        bytes,
      ])
    } catch {
      resolve({ ok: false, message: "Could not start the PDF form worker." })
    }
  })

export const inspectPdfFormInWorker = (bytes: ArrayBuffer) =>
  run<PdfFormInspection>("inspect", bytes)

export const fillPdfFormInWorker = (bytes: ArrayBuffer, values: PdfFormValues) =>
  run<ArrayBuffer>("fill", bytes, values)
