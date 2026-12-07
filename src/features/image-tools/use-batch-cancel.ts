import { useRef, useState } from "react"

/**
 * Tracks one cancellable run. The signal is passed to the domain process, which
 * interrupts its Effect fiber when aborted.
 */
export function useBatchCancel() {
  const controller = useRef<AbortController | null>(null)
  const [canceled, setCanceled] = useState(false)

  const start = () => {
    const next = new AbortController()

    controller.current = next
    setCanceled(false)

    return next.signal
  }

  const finish = () => {
    controller.current = null
  }

  const cancel = () => {
    controller.current?.abort()
    controller.current = null
    setCanceled(true)
  }

  const reset = () => {
    const active = controller.current !== null

    controller.current?.abort()
    controller.current = null

    if (active) setCanceled(true)
  }

  return { canceled, start, finish, cancel, reset }
}
