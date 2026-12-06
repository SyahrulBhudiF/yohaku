import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import type { FileBatchError } from "@/infrastructure/errors/file-batch"
import type { FileBatchOutput } from "@/libs/schemas/file-batch"

export type ConvertBatch = (files: ReadonlyArray<File>) => Promise<FileBatchOutput>

export function useFileBatch(convert: ConvertBatch | undefined) {
  const [files, setFiles] = useState<ReadonlyArray<File>>([])
  const [url, setUrl] = useState<string | null>(null)
  const objectUrl = useRef<string | null>(null)
  const mutation = useMutation<FileBatchOutput, FileBatchError | Error, ReadonlyArray<File>>({
    ...(convert ? { mutationFn: convert } : {}),
    gcTime: 0,
  })

  // architecture: external synchronization
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )

  const select = (selected: ReadonlyArray<File>) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)

    objectUrl.current = null
    mutation.reset()
    setUrl(null)
    setFiles(selected)
  }

  const run = () =>
    mutation.mutate(files, {
      onSuccess: ({ blob }) => {
        objectUrl.current = URL.createObjectURL(blob)
        setUrl(objectUrl.current)
      },
    })

  return { files, select, mutation, url, run }
}
