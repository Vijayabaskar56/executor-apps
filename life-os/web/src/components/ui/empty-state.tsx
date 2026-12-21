import { CloudOff, type LucideIcon, RefreshCw } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn.ts"
import { Icon } from "@/lib/icons.tsx"
import { Button } from "./button.tsx"

interface EmptyStateProps {
  icon: LucideIcon
  /** A short heading, for a state that fills a page or a panel. */
  title?: string
  /** One sentence: what is missing and why, or what to do next. */
  children: ReactNode
  /** The one control that moves the user on, such as a link to Settings. */
  action?: ReactNode
  /** `inline` sits inside a list or panel; `page` stands alone in the middle of a section. */
  size?: "inline" | "page"
  className?: string
}

/** What a place shows when it has nothing yet: an icon, one sentence and, usually, the way forward. */
export function EmptyState({ icon, title, children, action, size = "inline", className }: EmptyStateProps) {
  const page = size === "page"
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center",
        page ? "rounded-panel border border-line bg-surface px-6 py-12 sm:py-16" : "rounded-control bg-inset/60 px-4 py-6",
        className,
      )}
    >
      <span className={cn("grid place-items-center rounded-full bg-inset text-ink-2", page ? "size-12" : "size-9")}>
        <Icon icon={icon} size={page ? 22 : 17} />
      </span>
      {title !== undefined && <h2 className={cn("mt-3 font-semibold text-ink", page ? "text-lg" : "text-sm")}>{title}</h2>}
      <p className={cn("max-w-sm text-ink-2", title === undefined ? "mt-3" : "mt-1", page ? "text-sm" : "text-[13px]")}>{children}</p>
      {action !== undefined && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** A read that failed, said calmly, with a way to try again. */
export function ErrorState({ what, message, onRetry, className }: { what: string; message: string; onRetry?: () => void; className?: string }) {
  return (
    <EmptyState
      icon={CloudOff}
      title={`Could not read ${what}`}
      size="page"
      className={className}
      action={
        onRetry === undefined ? undefined : (
          <Button variant="outline" onClick={onRetry}>
            <Icon icon={RefreshCw} size={14} />
            Try again
          </Button>
        )
      }
    >
      {message}
    </EmptyState>
  )
}
