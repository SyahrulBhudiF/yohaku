import init, {
  extract_markdown_from_docx,
  initSync,
} from "@/libs/wasm/document-core/document_core.js"

let ready: Promise<unknown> | null = null

const ensureReady = async () => {
  ready ??= init().catch((cause: unknown) => {
    ready = null
    throw cause
  })
  await ready
}

/** Initializes the Blood document core synchronously for Node tests. */
export const initDocumentCoreForTests = (module: WebAssembly.Module) => {
  initSync({ module })
  ready = Promise.resolve()
}

export const extractMarkdownFromDocxWasm = async (bytes: Uint8Array): Promise<string | null> => {
  await ensureReady()
  const markdown = extract_markdown_from_docx(bytes)

  if (markdown.length === 0) {
    return null
  }

  return new TextDecoder().decode(markdown)
}
