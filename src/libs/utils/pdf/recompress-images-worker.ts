import { recompressPdfImages } from "./recompress-images"

interface RecompressRequest {
  readonly id: number
  readonly bytes: ArrayBuffer
  readonly quality: number
}

type RecompressResponse =
  | {
      readonly id: number
      readonly ok: true
      readonly bytes: ArrayBuffer
      readonly recompressed: number
    }
  | { readonly id: number; readonly ok: false; readonly message: string }

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<RecompressRequest>) => void) | null
  postMessage: (message: RecompressResponse, transfer?: Transferable[]) => void
}

const handle = async (data: RecompressRequest) => {
  try {
    const result = await recompressPdfImages(new Uint8Array(data.bytes), data.quality)
    const bytes = result.bytes.buffer as ArrayBuffer

    scope.postMessage({ id: data.id, ok: true, bytes, recompressed: result.recompressed }, [bytes])
  } catch (cause) {
    scope.postMessage({
      id: data.id,
      ok: false,
      message: cause instanceof Error ? cause.message : "Could not recompress the PDF images.",
    })
  }
}

let queue = Promise.resolve()

scope.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data))
}
