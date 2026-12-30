import { useMutation } from "@tanstack/react-query"
import { useRef, useState } from "react"

import { MAX_VIDEO_GIF_INPUT_BYTES, type VideoGifFormValues } from "@/libs/schemas/video-gif"
import { convertVideoToGif } from "./process"
import { useVideoToGifStore } from "./store"
import { isVideoFile } from "./validation"

export function useVideoToGif() {
  const { file, result, setFile, setResult, clearResult, reset } = useVideoToGifStore()
  const [selectionError, setSelectionError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [canceled, setCanceled] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const convert = useMutation({
    mutationFn: ({
      selectedFile,
      options,
      signal,
    }: {
      selectedFile: File
      options: VideoGifFormValues
      signal: AbortSignal
    }) => convertVideoToGif(selectedFile, options, setProgress, signal),
    onMutate: () => setProgress(0),
    onSuccess: (output, input) => {
      if (useVideoToGifStore.getState().file === input.selectedFile) setResult(output)
    },
    onError: () => setProgress(0),
    onSettled: () => {
      controller.current = null
    },
  })

  const run = (selectedFile: File, options: VideoGifFormValues) => {
    const next = new AbortController()

    controller.current = next
    setCanceled(false)
    convert.mutate({ selectedFile, options, signal: next.signal })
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

    if (!isVideoFile(selected)) {
      setSelectionError("Choose a video file.")

      return
    }

    if (selected.size === 0 || selected.size > MAX_VIDEO_GIF_INPUT_BYTES) {
      setSelectionError(
        selected.size === 0
          ? "This video file is empty."
          : `Video files can be at most ${MAX_VIDEO_GIF_INPUT_BYTES / 1024 / 1024} MB.`,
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
    clearResult,
  }
}
