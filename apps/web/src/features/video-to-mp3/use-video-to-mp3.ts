import { useMutation } from "@tanstack/react-query"
import { useRef, useState } from "react"

import { MAX_VIDEO_BYTES } from "@/libs/schemas/video"
import { convertVideoToMp3 } from "./process"
import { useVideoToMp3Store } from "./store"
import { isMediaFile } from "./validation"

export function useVideoToMp3() {
  const { file, result, setFile, setResult, reset } = useVideoToMp3Store()
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [canceled, setCanceled] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const convert = useMutation({
    mutationFn: ({ file, signal }: { file: File; signal: AbortSignal }) =>
      convertVideoToMp3(file, setProgress, signal),
    onMutate: () => setProgress(0),
    onSuccess: (output, input) => {
      if (useVideoToMp3Store.getState().file === input.file) setResult(output)
    },
    onSettled: () => {
      controller.current = null
    },
  })

  const run = (selected: File) => {
    const next = new AbortController()

    controller.current = next
    setCanceled(false)
    convert.mutate({ file: selected, signal: next.signal })
  }

  const cancel = () => {
    controller.current?.abort()
    controller.current = null
    setCanceled(true)
    setProgress(0)
  }

  const selectFile = (selected: File | undefined) => {
    if (!selected) return

    convert.reset()
    controller.current?.abort()
    controller.current = null
    setCanceled(false)
    setProgress(0)
    setSelectionError(null)

    if (!isMediaFile(selected)) {
      setSelectionError("Choose a video or audio file.")

      return
    }

    if (selected.size === 0 || selected.size > MAX_VIDEO_BYTES) {
      setSelectionError(
        selected.size === 0
          ? "This media file is empty."
          : `Video and audio files can be at most ${MAX_VIDEO_BYTES / 1024 / 1024} MB.`,
      )

      return
    }

    setFile(selected)
  }

  const clear = () => {
    convert.reset()
    controller.current?.abort()
    controller.current = null
    setCanceled(false)
    setSelectionError(null)
    setProgress(0)
    reset()
  }

  return {
    file,
    result,
    selectionError,
    progress,
    convert,
    run,
    cancel,
    canceled,
    selectFile,
    clear,
  }
}
