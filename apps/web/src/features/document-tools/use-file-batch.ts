import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import type { FileBatchError } from "@/infrastructure/errors/file-batch"
import type { FileBatchRunOptions } from "@/infrastructure/services/file-batch"
import type { FileBatchOutput } from "@/libs/schemas/file-batch"

export type ConvertBatch = (
  files: ReadonlyArray<File>,
  options: FileBatchRunOptions,
) => Promise<FileBatchOutput>

export function useFileBatch(convert: ConvertBatch | undefined) {
  const [files, setFiles] = useState<ReadonlyArray<File>>([])
  const [url, setUrl] = useState<string | null>(null)
  const [settled, setSettled] = useState<ReadonlyArray<boolean | undefined>>([])
  const [started, setStarted] = useState<ReadonlyArray<boolean>>([])
  const [progress, setProgress] = useState<ReadonlyArray<unknown>>([])
  const [canceled, setCanceled] = useState(false)
  const objectUrl = useRef<string | null>(null)
  const controller = useRef<AbortController | null>(null)
  const mutation = useMutation<FileBatchOutput, FileBatchError | Error, FileBatchRunOptions>({
    ...(convert ? { mutationFn: (options) => convert(files, options) } : {}),
    gcTime: 0,
  })
  // Keep earlier successes available for a retry, but never present them as the
  // latest result when the latest run failed.
  const retryBase = mutation.data ?? mutation.variables?.previous
  const result = mutation.error ? undefined : retryBase
  const failures = mutation.error
    ? "failures" in mutation.error
      ? mutation.error.failures
      : undefined
    : result?.failures

  // architecture: external synchronization
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )

  const select = (selected: ReadonlyArray<File>) => {
    controller.current?.abort()
    controller.current = null

    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)

    objectUrl.current = null
    mutation.reset()
    setUrl(null)
    setSettled([])
    setStarted([])
    setProgress([])
    setCanceled(false)
    setFiles(selected)
  }

  const run = () => {
    const failed = new Set(retryBase?.failures.map(({ index }) => index))
    const next = new AbortController()

    controller.current = next
    setCanceled(false)
    setStarted([])
    setProgress([])
    setSettled(retryBase ? files.map((_, index) => (failed.has(index) ? undefined : true)) : [])
    mutation.mutate(
      {
        ...(retryBase ? { previous: retryBase } : {}),
        signal: next.signal,
        onStart: (index) =>
          setStarted((current) => {
            const next = [...current]

            next[index] = true

            return next
          }),
        onSettled: (index, ok) =>
          setSettled((current) => {
            const next = [...current]

            next[index] = ok

            return next
          }),
        onProgress: (index, nextProgress) =>
          setProgress((current) => {
            const next = [...current]

            next[index] = nextProgress

            return next
          }),
      },
      {
        onSuccess: ({ blob }) => {
          if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)

          const nextUrl = URL.createObjectURL(blob)

          objectUrl.current = nextUrl
          setUrl(nextUrl)
          controller.current = null
        },
        onError: () => {
          controller.current = null
        },
      },
    )
  }

  const cancel = () => {
    controller.current?.abort()
    controller.current = null
    setCanceled(true)
    setSettled([])
    setStarted([])
    setProgress([])
  }

  const aborted = Boolean(mutation.variables?.signal?.aborted)

  return {
    files,
    select,
    mutation,
    result,
    failures,
    settled,
    started,
    progress,
    canceled: canceled || aborted,
    url,
    run,
    cancel,
  }
}
