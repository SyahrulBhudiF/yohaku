import { fillPdfFormBytes, inspectPdfFormBytes } from "./form"
import type { PdfFormInspection, PdfFormValues } from "@/libs/schemas/pdf"

type Request =
  | { readonly id: number; readonly type: "inspect"; readonly bytes: ArrayBuffer }
  | {
      readonly id: number
      readonly type: "fill"
      readonly bytes: ArrayBuffer
      readonly values: PdfFormValues
    }

type Response =
  | { readonly id: number; readonly ok: true; readonly value: PdfFormInspection | ArrayBuffer }
  | { readonly id: number; readonly ok: false; readonly message: string }

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null
  postMessage: (message: Response, transfer?: Transferable[]) => void
}

scope.onmessage = async ({ data }) => {
  try {
    if (data.type === "inspect") {
      scope.postMessage({ id: data.id, ok: true, value: await inspectPdfFormBytes(data.bytes) })
    } else {
      const bytes = await fillPdfFormBytes(data.bytes, data.values)

      scope.postMessage({ id: data.id, ok: true, value: bytes }, [bytes])
    }
  } catch (cause) {
    scope.postMessage({
      id: data.id,
      ok: false,
      message: cause instanceof Error ? cause.message : "Could not process this PDF form.",
    })
  }
}
