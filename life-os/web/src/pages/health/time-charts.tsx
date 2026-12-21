import { Plus } from "lucide-react"
import { type ReactNode, useId } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import type { Health } from "../../../../schema.ts"
import { ChartPanel, ChartTooltip } from "@/components/charts/chart-parts.tsx"
import {
  barCursor,
  barProps,
  gridProps,
  lineCursor,
  lineProps,
  referenceProps,
  seriesColor,
  xAxisProps,
  yAxisProps,
} from "@/components/charts/theme.ts"
import { Button } from "@/components/ui/button.tsx"
import { Rolling } from "@/components/ui/number.tsx"
import { count, decimal, hoursAndMinutes, plural, shortDay, shortMonth, weekday } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"
import { average, type Band, type DaySlot, monthStartIn, type Timeline, valuesUpToToday, type WeekSlot, weightRuns } from "./timeline.ts"

/** Every time chart is this tall, in both ranges, so switching never moves the page. */
const CHART_HEIGHT = 168

/** The same margins on every chart, so the daily and weekly plots start and end at the same x. */
const CHART_MARGIN = { top: 8, right: 4, bottom: 0, left: 0 }

/** Past this many slots a bar is a sliver of a pixel or two, and rounded corners would turn it into a point. */
const DENSE_SLOTS = 120

/** The sleep a night worth aiming for, drawn as a dashed line on the sleep chart. */
const SLEEP_TARGET_HOURS = 7

/** The sleep axis steps in four-hour marks, topping out at the next mark above the longest night. */
const SLEEP_TICK_HOURS = 4

/** The sleep axis reaches at least this high, so the seven-hour line sits mid-chart with room for labels above it. */
const SLEEP_AXIS_MIN_TOP = 12

function sleepAxisTicks(nights: readonly number[]) {
  const top = Math.max(SLEEP_AXIS_MIN_TOP, Math.ceil(Math.max(...nights) / SLEEP_TICK_HOURS) * SLEEP_TICK_HOURS)
  return Array.from({ length: top / SLEEP_TICK_HOURS + 1 }, (_, index) => index * SLEEP_TICK_HOURS)
}

/** A band narrower than this has no room for its label; the hatching alone marks it. */
const HOLE_LABEL_MIN_WIDTH = 64

const barRadius = (slots: number): [number, number, number, number] => (slots > DENSE_SLOTS ? [1, 1, 0, 0] : barProps.radius)

const dayTitle = (day: string) => `${weekday(day)} ${shortDay(day)}`

/** Grows a 28px small button's tap area to 40px without changing how it looks. */
const SMALL_HIT_AREA = "relative before:absolute before:-inset-y-1.5 before:inset-x-0"

/** A unique id for one chart's hatching pattern; useId's punctuation is not safe inside url(#...). */
function usePatternId() {
  return `hole-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`
}

/** The diagonal hatching that fills a hole, in the hairline colour so it reads as "nothing here", not as data. */
function holePattern(id: string) {
  return (
    <defs>
      <pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1={0} y1={0} x2={0} y2={6} stroke="var(--line-strong)" strokeWidth={1} />
      </pattern>
    </defs>
  )
}

/** Names a hole in the middle of its band: "Nothing sent" over its dates. Recharts passes the band's box as viewBox. */
function HoleLabel({ band, viewBox }: { band: Band; viewBox?: { x?: number; y?: number; width?: number; height?: number } }) {
  const { x = 0, y = 0, width = 0, height = 0 } = viewBox ?? {}
  if (width < HOLE_LABEL_MIN_WIDTH) return null
  const middle = x + width / 2
  // Near the top of the band, clear of a reference line such as the sleep target lower down.
  const top = y + Math.min(height / 2 - 8, 22)
  return (
    <g>
      <rect x={middle - 52} y={top - 13} width={104} height={34} rx={6} fill="var(--surface)" />
      <text x={middle} y={top} textAnchor="middle" fontSize={11} fontWeight={500} fill="var(--ink-2)">
        Phone was quiet
      </text>
      <text x={middle} y={top + 14} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
        {`${shortDay(band.hole.from)} to ${shortDay(band.hole.to)}`}
      </text>
    </g>
  )
}

/**
 * Names a reference line at its left end, just above it. A halo in the surface colour keeps it
 * legible where it crosses a bar; Recharts passes the line's box as viewBox.
 */
function TargetLabel({ text, viewBox }: { text: string; viewBox?: { x?: number; y?: number } }) {
  const { x = 0, y = 0 } = viewBox ?? {}
  return (
    <text
      x={x + 4}
      y={y - 4}
      fontSize={11}
      fill="var(--ink-2)"
      stroke="var(--surface)"
      strokeWidth={3}
      strokeLinejoin="round"
      paintOrder="stroke"
    >
      {text}
    </text>
  )
}

// Called as functions, not rendered as components, so Recharts sees its own parts as direct children.
function holeBands(bands: readonly Band[], patternId: string) {
  return bands.map((band) => (
    <ReferenceArea
      key={band.hole.from}
      x1={band.x1}
      x2={band.x2}
      fill={`url(#${patternId})`}
      fillOpacity={1}
      strokeWidth={0}
      ifOverflow="hidden"
      label={<HoleLabel band={band} />}
    />
  ))
}

function dayAxis(timeline: Timeline) {
  return <XAxis {...xAxisProps} dataKey="day" ticks={timeline.dayTicks} tickFormatter={shortMonth} interval={0} />
}

function weekAxis(timeline: Timeline) {
  return (
    <XAxis
      {...xAxisProps}
      dataKey="weekStart"
      ticks={timeline.weekTicks}
      tickFormatter={(weekStart: string) => shortMonth(monthStartIn(weekStart) ?? weekStart)}
      interval={0}
    />
  )
}

// Recharts leaves a slot without a value out of the tooltip, so hovering a hole or a day still to
// come shows nothing. Each describe below only ever sees a slot that has its value.

/** "in the last 3 months" or "since" the axis start, for the line that stands in for an empty chart. */
const rangeWords = (timeline: Timeline) => (timeline.range === "quarter" ? "in the last 3 months" : `since ${shortDay(timeline.start)}`)

/** Stands in for a chart with nothing to plot: one plain line and the action that fixes it, at the chart's height. */
function ChartEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-control bg-inset/60 px-4 text-center" style={{ height: CHART_HEIGHT }}>
      <p className="text-[13px] text-ink-2">{children}</p>
      {action}
    </div>
  )
}

/** Sits the plot on the panel's floor, so two charts side by side share a baseline when only one has a legend. */
function PlotArea({ children }: { children: ReactNode }) {
  return <div className="flex h-full flex-col justify-end">{children}</div>
}

/** A quiet unit after a headline figure, such as "a day". */
function Unit({ children }: { children: ReactNode }) {
  return <span className="text-[13px] font-normal tracking-normal text-ink-2">{children}</span>
}

/** Holds the headline's line when a range has no figure, so the box keeps its height across a range switch. */
function NoFigure() {
  return <Unit>None in this range</Unit>
}

interface RangeChartProps {
  timeline: Timeline
  /** Switches to the year, offered when the short range has nothing to plot. */
  onShowYear: () => void
}

function ShowYear({ timeline, onShowYear }: RangeChartProps) {
  if (timeline.range === "year") return undefined
  return (
    <Button variant="outline" size="sm" onClick={onShowYear} className={SMALL_HIT_AREA}>
      Show the year
    </Button>
  )
}

/** Steps per day as bars; a day without data has no bar, never a zero one. */
export function StepsChart({ timeline, onShowYear }: RangeChartProps) {
  const patternId = usePatternId()
  const steps = valuesUpToToday(timeline, (day) => day.steps)
  const mean = average(steps)
  const describe = (slot: DaySlot) => ({
    title: dayTitle(slot.day),
    rows: [{ label: "Steps", value: slot.data?.steps === undefined ? "Nothing sent" : `${count(slot.data.steps)} steps`, color: seriesColor.blue }],
  })
  return (
    <ChartPanel
      title="Steps per day"
      value={mean === undefined ? <NoFigure /> : <Rolling value={Math.round(mean)} format={count} />}
      note={mean === undefined ? undefined : `average a day, ${plural(steps.length, "day")} with data`}
    >
      {mean === undefined ? (
        <ChartEmpty action={<ShowYear timeline={timeline} onShowYear={onShowYear} />}>The phone sent no steps {rangeWords(timeline)}.</ChartEmpty>
      ) : (
        <PlotArea>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <BarChart data={timeline.days} margin={CHART_MARGIN} barCategoryGap="12%">
              {holePattern(patternId)}
              <CartesianGrid {...gridProps} />
              {holeBands(timeline.dayBands, patternId)}
              {dayAxis(timeline)}
              <YAxis {...yAxisProps} tickFormatter={(value: number) => (value === 0 ? "0" : `${value / 1000}k`)} />
              <Tooltip content={<ChartTooltip<DaySlot> describe={describe} />} cursor={barCursor} isAnimationActive={false} />
              <Bar {...barProps} dataKey={(slot: DaySlot) => slot.data?.steps} fill={seriesColor.blue} radius={barRadius(timeline.days.length)} />
            </BarChart>
          </ResponsiveContainer>
        </PlotArea>
      )}
    </ChartPanel>
  )
}

/** Sleep per night as bars, with the seven-hour line to read them against. */
export function SleepChart({ timeline, onShowYear }: RangeChartProps) {
  const patternId = usePatternId()
  const nights = valuesUpToToday(timeline, (day) => day.sleepHours)
  const mean = average(nights)
  const sleepTicks = sleepAxisTicks(nights)
  const describe = (slot: DaySlot) => ({
    title: dayTitle(slot.day),
    rows: [
      {
        label: "Sleep",
        value: slot.data?.sleepHours === undefined ? "Nothing sent" : hoursAndMinutes(slot.data.sleepHours),
        color: seriesColor.blue,
      },
    ],
  })
  return (
    <ChartPanel
      title="Sleep per night"
      value={mean === undefined ? <NoFigure /> : <Rolling value={mean} format={hoursAndMinutes} />}
      note={mean === undefined ? undefined : `average a night, ${plural(nights.length, "night")} with data`}
    >
      {mean === undefined ? (
        <ChartEmpty action={<ShowYear timeline={timeline} onShowYear={onShowYear} />}>The phone sent no sleep {rangeWords(timeline)}.</ChartEmpty>
      ) : (
        <PlotArea>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <BarChart data={timeline.days} margin={CHART_MARGIN} barCategoryGap="12%">
              {holePattern(patternId)}
              <CartesianGrid {...gridProps} />
              {holeBands(timeline.dayBands, patternId)}
              {dayAxis(timeline)}
              <YAxis
                {...yAxisProps}
                domain={[0, sleepTicks.at(-1) ?? SLEEP_TICK_HOURS]}
                ticks={sleepTicks}
                tickFormatter={(value: number) => `${value}h`}
              />
              <Tooltip content={<ChartTooltip<DaySlot> describe={describe} />} cursor={barCursor} isAnimationActive={false} />
              <Bar {...barProps} dataKey={(slot: DaySlot) => slot.data?.sleepHours} fill={seriesColor.blue} radius={barRadius(timeline.days.length)} />
              <ReferenceLine
                {...referenceProps}
                y={SLEEP_TARGET_HOURS}
                label={<TargetLabel text={`${SLEEP_TARGET_HOURS}h target`} />}
              />
            </BarChart>
          </ResponsiveContainer>
        </PlotArea>
      )}
    </ChartPanel>
  )
}

const sum = (weeks: readonly WeekSlot[], pick: (week: NonNullable<WeekSlot["week"]>) => number) =>
  weeks.reduce((total, slot) => total + (slot.week === undefined ? 0 : pick(slot.week)), 0)

/** Runs and strength sessions per week. Both are counts of sessions, so they share one axis. */
export function TrainingChart({ timeline, onShowYear }: RangeChartProps) {
  const patternId = usePatternId()
  const known = timeline.weeks.filter((slot) => slot.week !== undefined)
  const runs = sum(known, (week) => week.runs)
  const strength = sum(known, (week) => week.strengthSessions)
  const describe = (slot: WeekSlot) => ({
    title: `Week of ${shortDay(slot.weekStart)}`,
    rows: [
      { label: "Runs", value: slot.week === undefined ? "Nothing sent" : plural(slot.week.runs, "run"), color: seriesColor.blue },
      { label: "Strength", value: slot.week === undefined ? "Nothing sent" : plural(slot.week.strengthSessions, "session"), color: seriesColor.orange },
    ],
  })
  const empty = runs + strength === 0
  return (
    <ChartPanel
      title="Sessions per week"
      value={
        <>
          <Rolling value={runs} format={count} /> <Unit>{runs === 1 ? "run" : "runs"}</Unit> <Rolling value={strength} format={count} />{" "}
          <Unit>strength</Unit>
        </>
      }
      legend={[
        { label: "Runs", color: seriesColor.blue },
        { label: "Strength", color: seriesColor.orange },
      ]}
    >
      {empty ? (
        <ChartEmpty action={<ShowYear timeline={timeline} onShowYear={onShowYear} />}>No runs or strength sessions {rangeWords(timeline)}.</ChartEmpty>
      ) : (
        <PlotArea>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <BarChart data={timeline.weeks} margin={CHART_MARGIN} barCategoryGap="18%">
              {holePattern(patternId)}
              <CartesianGrid {...gridProps} />
              {holeBands(timeline.weekBands, patternId)}
              {weekAxis(timeline)}
              <YAxis {...yAxisProps} allowDecimals={false} />
              <Tooltip content={<ChartTooltip<WeekSlot> describe={describe} />} cursor={barCursor} isAnimationActive={false} />
              <Bar {...barProps} dataKey={(slot: WeekSlot) => slot.week?.runs} stackId="sessions" fill={seriesColor.blue} radius={[2, 2, 0, 0]} />
              <Bar {...barProps} dataKey={(slot: WeekSlot) => slot.week?.strengthSessions} stackId="sessions" fill={seriesColor.orange} radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </PlotArea>
      )}
    </ChartPanel>
  )
}

/** Kilometres run per week; a different unit from the session counts, so its own chart. */
export function DistanceChart({ timeline, onShowYear }: RangeChartProps) {
  const patternId = usePatternId()
  const known = timeline.weeks.filter((slot) => slot.week !== undefined)
  const km = sum(known, (week) => week.runKm)
  const runs = sum(known, (week) => week.runs)
  const describe = (slot: WeekSlot) => ({
    title: `Week of ${shortDay(slot.weekStart)}`,
    rows: [{ label: "Running", value: slot.week === undefined ? "Nothing sent" : `${decimal(slot.week.runKm)} km`, color: seriesColor.blue }],
  })
  return (
    <ChartPanel
      title="Running distance per week"
      value={
        <>
          <Rolling value={Math.round(km * 10) / 10} format={decimal} /> <Unit>km</Unit>
        </>
      }
      note={`in ${plural(runs, "run")}`}
    >
      {km === 0 ? (
        <ChartEmpty action={<ShowYear timeline={timeline} onShowYear={onShowYear} />}>No runs {rangeWords(timeline)}.</ChartEmpty>
      ) : (
        <PlotArea>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <BarChart data={timeline.weeks} margin={CHART_MARGIN} barCategoryGap="18%">
              {holePattern(patternId)}
              <CartesianGrid {...gridProps} />
              {holeBands(timeline.weekBands, patternId)}
              {weekAxis(timeline)}
              <YAxis {...yAxisProps} tickFormatter={(value: number) => `${value}`} />
              <Tooltip content={<ChartTooltip<WeekSlot> describe={describe} />} cursor={barCursor} isAnimationActive={false} />
              <Bar {...barProps} dataKey={(slot: WeekSlot) => slot.week?.runKm} fill={seriesColor.blue} radius={barRadius(timeline.weeks.length)} />
            </BarChart>
          </ResponsiveContainer>
        </PlotArea>
      )}
    </ChartPanel>
  )
}

interface WeightSlot {
  day: string
  kg: number | undefined
  /** Which unbroken run of weights this point belongs to; each run is its own line. */
  run: number | undefined
}

const describeWeight = (slot: WeightSlot) => ({
  title: dayTitle(slot.day),
  rows: [{ label: "Weight", value: slot.kg === undefined ? "Nothing sent" : `${decimal(slot.kg)} kg`, color: seriesColor.blue }],
})

interface WeightChartProps {
  timeline: Timeline
  /** Every weight on record, for the latest one when the range holds too few to draw. */
  allWeights: Health["weights"]
  onLog: () => void
}

/** Weight as a line with its points; a hole in the data breaks the line. */
export function WeightChart({ timeline, allWeights, onLog }: WeightChartProps) {
  const patternId = usePatternId()
  const latest = allWeights.at(-1)
  const inRange = timeline.weights
  const runs = weightRuns(inRange, timeline.holes)
  const runOf = new Map(runs.flatMap((run, index) => run.map((weight) => [weight.day, { kg: weight.kg, run: index }] as const)))
  const slots: WeightSlot[] = timeline.days.map((slot) => ({ day: slot.day, kg: runOf.get(slot.day)?.kg, run: runOf.get(slot.day)?.run }))
  const logButton = (
    <Button variant="outline" size="sm" onClick={onLog} className={SMALL_HIT_AREA}>
      <Icon icon={Plus} size={14} />
      Log weight
    </Button>
  )
  return (
    <ChartPanel
      title="Weight"
      value={
        latest === undefined ? undefined : (
          <>
            <Rolling value={latest.kg} format={decimal} /> <Unit>kg</Unit>
          </>
        )
      }
      // Kept to one short line in every range, so the box never changes height on a phone when the range switches.
      note={latest === undefined ? undefined : `on ${shortDay(latest.day)}`}
      action={inRange.length >= 2 ? logButton : undefined}
    >
      {inRange.length < 2 ? (
        <ChartEmpty action={logButton}>
          {latest === undefined
            ? "No weight logged yet."
            : inRange.length === 0
              ? `No weight logged ${rangeWords(timeline)}.`
              : `One weight logged ${rangeWords(timeline)}; log another to see the trend.`}
        </ChartEmpty>
      ) : (
        <PlotArea>
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <LineChart data={slots} margin={CHART_MARGIN}>
              {holePattern(patternId)}
              <CartesianGrid {...gridProps} />
              {holeBands(timeline.dayBands, patternId)}
              {dayAxis(timeline)}
              <YAxis
                {...yAxisProps}
                domain={[(low: number) => Math.floor(low - 0.5), (high: number) => Math.ceil(high + 0.5)]}
                allowDecimals={false}
                tickFormatter={(value: number) => decimal(value)}
              />
              <Tooltip content={<ChartTooltip<WeightSlot> describe={describeWeight} />} cursor={lineCursor} isAnimationActive={false} />
              {runs.map((run, index) => (
                <Line
                  key={run[0]?.day ?? index}
                  {...lineProps}
                  // Straight segments: with a handful of points, a curve would suggest readings that were never taken.
                  type="linear"
                  dataKey={(slot: WeightSlot) => (slot.run === index ? slot.kg : undefined)}
                  stroke={seriesColor.blue}
                  connectNulls
                  dot={{ r: 3.5, fill: seriesColor.blue, stroke: "var(--surface)", strokeWidth: 1.5 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </PlotArea>
      )}
    </ChartPanel>
  )
}
