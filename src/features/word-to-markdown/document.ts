import { extractMarkdownFromDocxWasm } from "@/libs/utils/document-wasm"

export const extractMarkdownFromDocx = async (bytes: Uint8Array) =>
  extractMarkdownFromDocxWasm(bytes)
