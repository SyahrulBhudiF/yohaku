import { DownloadIcon } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/libs/utils/cn"

/**
 * Download links carry file names, which can be longer than a phone screen.
 * Wrap the label instead of letting it stretch the page horizontally.
 */
export function DownloadButton({
  url,
  fileName,
  label,
  className,
  anchorRef,
  children,
}: {
  readonly url: string
  readonly fileName: string
  readonly label: string
  readonly className?: string
  readonly anchorRef?: (node: HTMLAnchorElement | null) => void
  readonly children?: ReactNode
}) {
  return (
    <Button
      className={cn(
        "h-auto min-h-10 max-w-full shrink justify-start py-2 text-left whitespace-normal break-words",
        className,
      )}
      render={<a href={url} download={fileName} aria-label={label} ref={anchorRef} />}
      nativeButton={false}
    >
      {children ?? (
        <>
          <DownloadIcon aria-hidden="true" />
          {label}
        </>
      )}
    </Button>
  )
}
