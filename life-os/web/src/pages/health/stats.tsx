import { Dumbbell, Flame, Footprints, MoonStar, Plus, Route, Weight } from "lucide-react"
import type { ReactNode } from "react"
import type { Health, Period } from "../../../../schema.ts"
import { Skeleton } from "@/components/ui/layout.tsx"
import { Rolling } from "@/components/ui/number.tsx"
import { Stat } from "@/components/ui/stat.tsx"
import { count, daysBetween, decimal, hoursAndMinutes, plural, shortDay } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"

/** A weight older than this reads as out of date, and the tile asks for a new one. */
const STALE_WEIGHT_DAYS = 14

const TILE_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"

/** Stands in for a figure the phone did not send, smaller than a number so it never reads as one. */
function Missing({ children }: { children: ReactNode }) {
  return <span className="text-base font-medium tracking-normal text-ink-2">{children}</span>
}

/**
 * The weight tile opens the log. The kit's Stat has a link form but no button form, and a button
 * may not hold its block content, so a transparent button lies over a plain Stat instead.
 */
function WeightTile({ weights, today, onLog }: { weights: Health["weights"]; today: string; onLog: () => void }) {
  const latest = weights.at(-1)
  const stale = latest !== undefined && daysBetween(latest.day, today) > STALE_WEIGHT_DAYS
  const note = latest === undefined ? "Tap to log it" : stale ? `${shortDay(latest.day)}, log a new one` : `on ${shortDay(latest.day)}`
  return (
    <div className="group relative min-w-0 transition-transform duration-150 ease-out-quart has-active:scale-[0.99]">
      <Stat
        label="Weight"
        icon={Weight}
        value={latest === undefined ? <Missing>Not logged</Missing> : <Rolling value={latest.kg} format={decimal} />}
        unit={latest === undefined ? undefined : "kg"}
        note={note}
        className="h-full transition-colors duration-150 group-hover:border-line-strong"
      />
      <Icon icon={Plus} size={16} className="absolute top-4 right-4 text-ink-3 transition-colors duration-150 group-hover:text-ink" />
      <button
        type="button"
        onClick={onLog}
        aria-label={latest === undefined ? "Log your weight" : `Weight ${decimal(latest.kg)} kg on ${shortDay(latest.day)}. Log a new weight`}
        className="absolute inset-0 rounded-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      />
    </div>
  )
}

/** Six placeholder tiles at the real tiles' height, while this week's totals load. */
export function StatsSkeleton() {
  return (
    <div className={TILE_GRID} aria-hidden="true">
      {["steps", "sleep", "running", "strength", "streak", "weight"].map((tile) => (
        <Skeleton key={tile} className="h-[112px] rounded-panel" />
      ))}
    </div>
  )
}

interface HealthStatsProps {
  week: Period | undefined
  health: Health
  onLogWeight: () => void
}

/** This week in six figures: steps, sleep, running, strength, the run streak and the latest weight. */
export function HealthStats({ week, health, onLogWeight }: HealthStatsProps) {
  if (week === undefined) return <StatsSkeleton />
  const streak = health.runStreakWeeks
  return (
    <div className={TILE_GRID}>
      <Stat
        label="Steps"
        icon={Footprints}
        value={week.stepsAvg === undefined ? <Missing>None yet</Missing> : count(week.stepsAvg)}
        note={week.stepsAvg === undefined ? "Phone sent no steps this week" : "a day this week"}
      />
      <Stat
        label="Sleep"
        icon={MoonStar}
        value={week.sleepAvg === undefined ? <Missing>None yet</Missing> : hoursAndMinutes(week.sleepAvg)}
        note={week.sleepAvg === undefined ? "Phone sent no sleep this week" : "a night this week"}
      />
      <Stat
        label="Running"
        icon={Route}
        value={decimal(week.runKm)}
        unit="km"
        note={week.runs === 0 ? "No runs yet this week" : `${plural(week.runs, "run")} this week`}
      />
      <Stat
        label="Strength"
        icon={Dumbbell}
        value={count(week.strengthSessions)}
        unit={week.strengthSessions === 1 ? "session" : "sessions"}
        note="this week"
      />
      <Stat
        label="Run streak"
        icon={Flame}
        value={count(streak)}
        unit={streak === 1 ? "week" : "weeks"}
        note={streak === 0 ? "A run this week starts one" : "in a row with a run"}
      />
      <WeightTile weights={health.weights} today={health.today} onLog={onLogWeight} />
    </div>
  )
}
