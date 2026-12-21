import { ArrowUpRight, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn.ts"
import { Icon } from "@/lib/icons.tsx"

interface StatProps {
  label: string
  icon: LucideIcon
  /** The figure, already formatted. */
  value: ReactNode
  /** A small unit after the figure, such as "km". */
  unit?: string
  /** One quiet line under the figure: the period or a comparison. */
  note?: ReactNode
  /** A sparkline or a ring under the note. */
  children?: ReactNode
  /** Makes the whole tile a link to the section that has the detail. */
  href?: string
  className?: string
}

/** One headline number in its own box. */
export function Stat({ label, icon, value, unit, note, children, href, className }: StatProps) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
        <Icon icon={icon} size={14} />
        <span className="truncate">{label}</span>
        {href !== undefined && (
          <Icon
            icon={ArrowUpRight}
            size={14}
            className="ml-auto text-ink-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        )}
      </p>
      <p className="mt-2 flex items-baseline gap-1">
        <span className="tabular text-2xl leading-7 font-semibold tracking-tight text-ink">{value}</span>
        {unit !== undefined && <span className="text-[13px] text-ink-2">{unit}</span>}
      </p>
      {note !== undefined && <p className="mt-0.5 truncate text-[13px] text-ink-2">{note}</p>}
      {children !== undefined && <div className="mt-3">{children}</div>}
    </>
  )
  const box = "block min-w-0 rounded-panel border border-line bg-surface p-4"
  if (href === undefined) return <div className={cn(box, className)}>{body}</div>
  return (
    <a href={href} className={cn(box, "group transition-[border-color,transform] duration-150 ease-out-quart hover:border-line-strong active:scale-[0.99]", className)}>
      {body}
    </a>
  )
}
