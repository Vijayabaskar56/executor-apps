import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/cn.ts"

/**
 * A boxed surface, for one separate object: a chart, a goal, a form. Lists and plain groups of
 * text stay flat on the page under a Section instead.
 */
export function Panel({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-panel border border-line bg-surface p-4", className)} {...props} />
}

interface SectionProps {
  title: string
  /** A count or a short note beside the title. */
  note?: ReactNode
  /** A control on the right, such as a range switch or a link. */
  action?: ReactNode
  children: ReactNode
  className?: string
}

/** A flat group on the page: a small label, then its content. */
export function Section({ title, note, action, children, className }: SectionProps) {
  return (
    <section className={cn("min-w-0", className)}>
      <header className="mb-2.5 flex min-h-7 items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-baseline gap-2 text-[13px] font-medium text-ink-2">
          <span className="truncate">{title}</span>
          {note !== undefined && <span className="tabular font-normal whitespace-nowrap text-ink-3">{note}</span>}
        </h2>
        {action}
      </header>
      {children}
    </section>
  )
}

/** A placeholder block while a query loads; it holds the space so nothing jumps when data arrives. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-control bg-inset", className)} aria-hidden="true" />
}

/** One line for when something could not be read or there is nothing to show yet. */
export function Notice({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-[13px] text-ink-2", className)}>{children}</p>
}
