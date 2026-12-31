import type { LucideIcon } from "lucide-react"
import { CheckIcon, XIcon } from "lucide-react"
import type { CSSProperties, Ref } from "react"

import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/libs/utils/cn"

export type BatchProgressRowState = "pending" | "active" | "done" | "failed"

export type BatchProgressRow = {
  readonly id: string | number
  readonly name: string
  readonly state: BatchProgressRowState
  readonly status: string
  readonly fraction?: number | undefined
}

const BADGE_RADIUS = 20.5
const BADGE_CIRCUMFERENCE = 2 * Math.PI * BADGE_RADIUS

const extensionLabel = (name: string) => {
  const dot = name.lastIndexOf(".")

  if (dot <= 0 || dot === name.length - 1) return null

  const extension = name.slice(dot + 1)

  return extension.length <= 4 ? extension.toUpperCase() : null
}

function BatchFileBadge({
  state,
  fraction,
  label,
  icon: Icon,
}: {
  readonly state: BatchProgressRowState
  readonly fraction?: number | undefined
  readonly label: string | null
  readonly icon: LucideIcon
}) {
  const indeterminate = state === "active" && fraction === undefined
  const progress = state === "done" ? 1 : (fraction ?? 0)

  return (
    <span className="relative grid size-11 shrink-0 place-items-center">
      {state === "active" && (
        <>
          <span
            aria-hidden="true"
            className="progress-ripple absolute inset-0 rounded-full border-2 border-primary/35"
          />
          <span
            aria-hidden="true"
            className="progress-ripple progress-ripple-late absolute inset-0 rounded-full border-2 border-primary/25"
          />
        </>
      )}
      <span
        className={cn(
          "grid size-8 place-items-center rounded-full text-[0.625rem] leading-none font-bold tracking-tight transition-colors",
          state === "pending" && "bg-surface-container-high text-muted-foreground",
          state === "active" && "bg-surface-container-lowest text-primary",
          state === "done" && "bg-primary text-primary-foreground",
          state === "failed" && "bg-destructive text-background",
        )}
      >
        {state === "done" ? (
          <CheckIcon aria-hidden="true" className="progress-pop size-4" strokeWidth={3} />
        ) : state === "failed" ? (
          <XIcon aria-hidden="true" className="size-4" strokeWidth={3} />
        ) : label ? (
          label
        ) : (
          <Icon aria-hidden="true" className="size-4" />
        )}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 48 48"
        className={cn("absolute inset-0 size-11 -rotate-90", indeterminate && "progress-spin")}
      >
        <circle
          cx="24"
          cy="24"
          r={BADGE_RADIUS}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          className={cn(
            "transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none",
            state === "failed"
              ? "stroke-destructive"
              : state === "pending"
                ? "stroke-outline-variant"
                : "stroke-primary",
          )}
          strokeDasharray={
            state === "pending"
              ? "2 6"
              : indeterminate
                ? `${BADGE_CIRCUMFERENCE * 0.28} ${BADGE_CIRCUMFERENCE * 0.72}`
                : BADGE_CIRCUMFERENCE
          }
          strokeDashoffset={
            state === "pending" || indeterminate ? 0 : BADGE_CIRCUMFERENCE * (1 - progress)
          }
        />
      </svg>
    </span>
  )
}

export function BatchProgressCard({
  icon: Icon,
  title,
  subtitle,
  progressText,
  progressLabel,
  listLabel,
  rows,
  pending,
  titleRef,
}: {
  readonly icon: LucideIcon
  readonly title: string
  readonly subtitle?: string | undefined
  readonly progressText: string
  readonly progressLabel: string
  readonly listLabel: string
  readonly rows: ReadonlyArray<BatchProgressRow>
  readonly pending: boolean
  readonly titleRef?: Ref<HTMLParagraphElement>
}) {
  const settledCount = rows.filter((row) => row.state === "done" || row.state === "failed").length
  const overallValue = rows.reduce((total, row) => {
    if (row.state === "done" || row.state === "failed") return total + 1
    if (row.state === "active") return total + (row.fraction ?? 0.08)

    return total
  }, 0)

  return (
    <Card size="sm" className="relative overflow-hidden py-0">
      {pending && (
        <svg
          aria-hidden="true"
          viewBox="0 0 140 140"
          className="progress-garden pointer-events-none absolute -top-10 -right-8 size-36 origin-center text-tertiary/20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          data-active="true"
        >
          <circle cx="70" cy="70" r="22" />
          <circle cx="70" cy="70" r="38" />
          <circle cx="70" cy="70" r="54" />
        </svg>
      )}
      <CardContent className="relative p-4">
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-tertiary-container text-on-tertiary-container">
            {pending && (
              <>
                <span
                  aria-hidden="true"
                  className="progress-ripple absolute inset-0 rounded-full border-2 border-tertiary/35"
                />
                <span
                  aria-hidden="true"
                  className="progress-ripple progress-ripple-late absolute inset-0 rounded-full border-2 border-tertiary/25"
                />
              </>
            )}
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p
              ref={titleRef}
              tabIndex={titleRef ? -1 : undefined}
              className="font-medium outline-none"
            >
              {title}
            </p>
            {pending && subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          {pending && (
            <span
              key={settledCount}
              className="progress-pop grid h-9 min-w-14 shrink-0 place-items-center rounded-full bg-primary px-3 text-sm font-semibold tabular-nums text-primary-foreground"
            >
              {settledCount} / {rows.length}
            </span>
          )}
        </div>
        {pending && (
          <Progress
            className="mt-4"
            value={overallValue}
            max={rows.length}
            aria-label={progressLabel}
            getAriaValueText={() => progressText}
            trackClassName="h-2.5 bg-primary-container"
            indicatorClassName="progress-bar relative rounded-full bg-primary"
          />
        )}
        <ul
          className="mt-3 flex max-h-56 flex-col gap-2 overflow-auto text-sm"
          aria-label={listLabel}
        >
          {rows.map((row, index) => (
            <li
              key={row.id}
              style={{ "--progress-row-index": Math.min(index, 5) } as CSSProperties}
              className={cn(
                "progress-row-enter flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors motion-reduce:transition-none",
                row.state === "active" &&
                  "border-transparent bg-primary-container text-on-primary-container",
                row.state === "done" && "border-primary/25 bg-primary-container/50 text-foreground",
                row.state === "failed" &&
                  "border-destructive/30 bg-error-container text-on-error-container",
                row.state === "pending" &&
                  "border-dashed border-outline-variant bg-transparent text-foreground",
              )}
            >
              <BatchFileBadge
                state={row.state}
                {...(row.fraction !== undefined ? { fraction: row.fraction } : {})}
                label={extensionLabel(row.name)}
                icon={Icon}
              />
              <div className="min-w-0 flex-1">
                <p className="leading-snug font-medium break-all">{row.name}</p>
                <p
                  className={cn(
                    "mt-0.5",
                    row.state === "active" || row.state === "done"
                      ? "text-on-primary-container/80"
                      : row.state === "failed"
                        ? "text-on-error-container/80"
                        : "text-muted-foreground",
                  )}
                >
                  {row.state === "active" && (
                    <span
                      aria-hidden="true"
                      className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-primary align-middle motion-reduce:animate-none"
                    />
                  )}
                  {row.status}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
