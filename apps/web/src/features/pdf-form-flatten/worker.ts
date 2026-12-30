import { flattenPdfFormBytes } from "./form"
import { PdfFormFlattenError } from "@/infrastructure/errors/pdf"

interface FlattenRequest {
  readonly id: number
  readonly bytes: ArrayBuffer
}

type FlattenResponse =
  | {
      readonly id: number
      readonly type: "result"
      readonly bytes: ArrayBuffer
      readonly fieldCount: number
      readonly pageCount: number
    }
  | { readonly id: number; readonly type: "error"; readonly message: string }

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<FlattenRequest>) => void) | null
  postMessage: (message: FlattenResponse, transfer?: Transferable[]) => void
}

scope.onmessage = async ({ data }) => {
  try {
    const result = await flattenPdfFormBytes(data.bytes)

    scope.postMessage(
      {
        id: data.id,
        type: "result",
        bytes: result.bytes,
        fieldCount: result.fieldCount,
        pageCount: result.pageCount,
      },
      [result.bytes],
    )
  } catch (cause) {
    scope.postMessage({
      id: data.id,
      type: "error",
      message:
        cause instanceof PdfFormFlattenError
          ? cause.message
          : "Could not flatten this PDF. Check that it is a valid, supported form.",
    })
  }
}
