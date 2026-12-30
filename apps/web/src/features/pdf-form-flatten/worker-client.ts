import { PdfFormFlattenError } from "@/infrastructure/errors/pdf"
import type { PdfFormFlattenBytes } from "./form"

type FlattenResponse =
  | ({ readonly id: number; readonly type: "result" } & PdfFormFlattenBytes)
  | { readonly id: number; readonly type: "error"; readonly message: string }

let nextId = 1

export const flattenPdfFormInWorker = (bytes: ArrayBuffer): Promise<PdfFormFlattenBytes> =>
  new Promise((resolve, reject) => {
    const id = nextId++
    let worker: Worker | null = null
    let settled = false

    const finish = (result: PdfFormFlattenBytes | PdfFormFlattenError) => {
      if (settled) return

      settled = true
      worker?.terminate()

      if (result instanceof PdfFormFlattenError) reject(result)
      else resolve(result)
    }

    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })

      worker.onmessage = ({ data }: MessageEvent<FlattenResponse>) => {
        if (data.id !== id) return

        if (data.type === "result") {
          finish({ bytes: data.bytes, fieldCount: data.fieldCount, pageCount: data.pageCount })
        } else {
          finish(new PdfFormFlattenError({ message: data.message }))
        }
      }

      worker.onerror = ({ message }) =>
        finish(new PdfFormFlattenError({ message: message || "The PDF worker failed." }))
      worker.onmessageerror = () =>
        finish(
          new PdfFormFlattenError({ message: "The PDF worker returned an unreadable result." }),
        )
      worker.postMessage({ id, bytes }, [bytes])
    } catch {
      if (settled) return

      settled = true
      worker?.terminate()
      reject(new PdfFormFlattenError({ message: "Could not start the PDF processing worker." }))
    }
  })
