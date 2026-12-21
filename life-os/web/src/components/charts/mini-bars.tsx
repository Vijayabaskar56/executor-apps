import { cn } from "@/lib/cn.ts"

interface MiniBarsProps {
  /** One slot per bar, in order. A missing value leaves a short stub, so the days still line up. */
  values: readonly (number | undefined)[]
  /** What each bar says on hover, such as "Tue 8 Dec: 5,356 steps". Same order as `values`. */
  titles: readonly string[]
  /** The bar to draw at full strength, such as today; the rest are quieter. */
  highlight?: number
  color: string
  /** What the bars show, for screen readers, such as "Steps per day this week". */
  label: string
  className?: string
}

/** A handful of small bars with no axes, for a stat tile: one per day of the week, say. */
export function MiniBars({ values, titles, highlight, color, label, className }: MiniBarsProps) {
  const top = Math.max(...values.map((value) => value ?? 0), 1)
  return (
    <div role="img" aria-label={label} className={cn("flex h-8 items-end gap-1", className)}>
      {values.map((value, index) => (
        <span
          // The slots are fixed positions (days of a week), so their order is their identity.
          key={titles[index] ?? index}
          title={titles[index]}
          className="min-w-0 flex-1 rounded-t-[3px] transition-[height] duration-300 ease-out-quart"
          style={
            value === undefined
              ? { height: 2, background: "var(--line-strong)" }
              : { height: `${Math.max((value / top) * 100, 8)}%`, background: color, opacity: highlight === undefined || highlight === index ? 1 : 0.4 }
          }
        />
      ))}
    </div>
  )
}
