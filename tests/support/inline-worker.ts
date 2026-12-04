import { AsyncLocalStorage } from "node:async_hooks"

import { vi } from "vitest"

// Load the real handler once and run it in-process. Only the transport and
// isolation are replaced; transfer lists still detach via structuredClone.
export const loadInlineWorker = async (load: () => Promise<unknown>) => {
  type Post = (data: unknown) => void
  type Event = { data: unknown }

  const reply = new AsyncLocalStorage<Post>()
  const scope = {
    onmessage: null as ((event: Event) => Promise<void>) | null,
    postMessage: (data: unknown, transfer: Transferable[] = []) =>
      reply.getStore()?.(structuredClone(data, { transfer })),
  }

  vi.stubGlobal("self", scope)

  try {
    await load()
  } finally {
    vi.unstubAllGlobals()
  }

  const handleMessage = scope.onmessage

  if (!handleMessage) throw new Error("Worker did not register a message handler")

  return class InlineWorker {
    onmessage: ((event: Event) => void) | null = null
    onerror: ((error: { message: string }) => void) | null = null
    onmessageerror: (() => void) | null = null

    postMessage(data: unknown, transfer: Transferable[] = []) {
      const event = { data: structuredClone(data, { transfer }) }

      queueMicrotask(() => {
        reply.run(
          (response) => this.onmessage?.({ data: response }),
          () => {
            void handleMessage(event).catch((error: Error) => this.onerror?.(error))
          },
        )
      })
    }

    terminate() {
      this.onmessage = null
    }
  }
}
