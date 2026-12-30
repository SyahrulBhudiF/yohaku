import { useId, useState } from "react"

import { ProcessingErrorMessage } from "@/components/processing-error-message"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useLocale } from "@/libs/stores/locale"
import { formatBytes } from "@/libs/utils/format"

interface PasswordPromptProps {
  readonly name: string
  readonly size: number
  readonly message: string
  readonly busy: boolean
  readonly onUnlock: (password: string) => void
  readonly onRemove: () => void
}

export function PasswordPrompt({
  name,
  size,
  message,
  busy,
  onUnlock,
  onRemove,
}: PasswordPromptProps) {
  const id = useId()
  const isIndonesian = useLocale((state) => state.locale) === "id"
  const [password, setPassword] = useState("")

  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-surface-container-low p-4 ring-1 ring-outline-variant"
      onSubmit={(event) => {
        event.preventDefault()
        onUnlock(password)
      }}
    >
      <div className="flex flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="text-xs text-muted-foreground">
          {formatBytes(size)} · {isIndonesian ? "dilindungi kata sandi" : "password-protected"}
        </span>
      </div>
      <p id={`${id}-message`} role="alert" className="text-sm text-on-surface-variant">
        <ProcessingErrorMessage>{message}</ProcessingErrorMessage>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={id} className="sr-only">
          {isIndonesian ? `Kata sandi untuk ${name}` : `Password for ${name}`}
        </label>
        <Input
          id={id}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={isIndonesian ? "Kata sandi PDF" : "PDF password"}
          aria-describedby={`${id}-message`}
          className="h-10 sm:flex-1"
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={busy || password.length === 0}>
            {busy
              ? isIndonesian
                ? "Membuka PDF…"
                : "Unlocking…"
              : isIndonesian
                ? "Buka PDF"
                : "Unlock"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onRemove} disabled={busy}>
            {isIndonesian ? "Hapus" : "Remove"}
          </Button>
        </div>
      </div>
    </form>
  )
}
