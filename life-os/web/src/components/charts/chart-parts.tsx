import type { ReactNode } from "react"
import { cn } from "@/lib/cn.ts"
import { Panel } from "../ui/layout.tsx"

export interface TooltipRow {
  label: string
  value: string
  /** The series colour, shown as a swatch; the text stays in ink. */
  color?: string
}

interface ChartTooltipProps<Datum> {
  /** Turns the hovered data point into the tooltip's title and rows. */
  describe: (datum: Datum) => { title: string; rows: readonly TooltipRow[] }
  // Recharts fills these in when it renders the element passed as `content`.
  active?: boolean
  payload?: readonly { payload?: Datum }[]
}

/**
 * The hover box for a Recharts chart: `<Tooltip content={<ChartTooltip describe={...} />} />`.
 * It reads the whole data point, so a chart can show values it does not draw.
 */
export function ChartTooltip<Datum>({ describe, active, payload }: ChartTooltipProps<Datum>) {
  const datum = payload?.[0]?.payload
  if (!active || datum === undefined) return null
  const { title, rows } = describe(datum)
  return (
    <div className="min-w-32 rounded-control border border-line bg-surface px-2.5 py-2 text-xs shadow-pop">
      <p className="font-medium text-ink">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="mt-1 flex items-center gap-1.5 text-ink-2">
          {row.color !== undefined && <span className="size-2 rounded-[2px]" style={{ background: row.color }} />}
          <span>{row.label}</span>
          <span className="tabular ml-auto pl-3 font-medium text-ink">{row.value}</span>
        </p>
      ))}
    </div>
  )
}

export interface LegendItem {
  label: string
  color: string
  /** Drawn as a dashed stroke, for a comparison line. */
  dashed?: boolean
}

/** Names the series of a chart with two or more. A one-series chart is named by its title instead. */
export function Legend({ items, className }: { items: readonly LegendItem[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2", className)}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          {item.dashed ? (
            <span className="h-0 w-3 border-t-2 border-dashed" style={{ borderColor: item.color }} />
          ) : (
            <span className="size-2 rounded-[2px]" style={{ background: item.color }} />
          )}
          {item.label}
        </li>
      ))}
    </ul>
  )
}

interface ChartPanelProps {
  /** What the chart shows, such as "Steps per day" — not a conclusion. */
  title: string
  /** The headline figure for the period, in text ink. */
  value?: ReactNode
  /** A short caveat or the period, beside the value. */
  note?: ReactNode
  legend?: readonly LegendItem[]
  /** A control on the right, such as a range switch. */
  action?: ReactNode
  children: ReactNode
  className?: string
}

/** A chart in its own box: title and figure above, the plot below at a fixed height so the page does not jump. */
export function ChartPanel({ title, value, note, legend, action, children, className }: ChartPanelProps) {
  return (
    <Panel className={cn("flex min-w-0 flex-col", className)}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[13px] font-medium text-ink-2">{title}</h3>
          {(value !== undefined || note !== undefined) && (
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              {value !== undefined && <span className="tabular text-2xl leading-7 font-semibold tracking-tight text-ink">{value}</span>}
              {note !== undefined && <span className="text-[13px] text-ink-2">{note}</span>}
            </p>
          )}
        </div>
        {action}
      </header>
      {legend !== undefined && legend.length > 1 && <Legend items={legend} className="mt-2" />}
      <div className="mt-3 min-w-0 flex-1">{children}</div>
    </Panel>
  )
}
