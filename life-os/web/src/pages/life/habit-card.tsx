import { Archive } from "lucide-react"
import type { ReactNode } from "react"
import type { Habit } from "../../../../schema.ts"
import { Streak } from "@/components/habit-parts.tsx"
import { Button } from "@/components/ui/button.tsx"
import { Check } from "@/components/ui/check.tsx"
import { Hint } from "@/components/ui/hint.tsx"
import { Panel } from "@/components/ui/layout.tsx"
import { Rolling } from "@/components/ui/number.tsx"
import { toggleHabit } from "@/lib/actions.ts"
import { count } from "@/lib/format.ts"
import { habitIcon, Icon } from "@/lib/icons.tsx"
import { DAILY, isPending } from "@/lib/project.ts"
import { HabitHeatmap } from "./heatmap.tsx"

/** How this month compares with what the target expects by today, in words. */
function monthPace(habit: Habit) {
  const ahead = habit.monthDone - Math.round(habit.monthSoFar)
  if (ahead === 0) return "on pace"
  return ahead > 0 ? `${count(ahead)} ahead of pace` : `${count(-ahead)} behind pace`
}

function weekNote(habit: Habit) {
  const left = habit.weekTarget - habit.weekDone
  return left <= 0 ? "target met" : `${count(left)} to go`
}

function Figure({ label, value, total, note }: { label: string; value: number; total?: number; note: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="tabular mt-0.5 text-sm font-medium text-ink">
        <Rolling value={value} />
        {total !== undefined && <span className="font-normal text-ink-2"> of {count(total)}</span>}
      </dd>
      <dd className="truncate text-xs text-ink-3">{note}</dd>
    </div>
  )
}

/** One habit: today's tick, how the week and month stand, and its last weeks as a heatmap. */
interface HabitCardProps {
  habit: Habit
  today: string
  /** Offered for habits Personal OS keeps itself; TickTick's own habits are archived in TickTick. */
  onArchive?: (habit: Habit) => void
}

export function HabitCard({ habit, today, onArchive }: HabitCardProps) {
  const pending = isPending(habit.id)
  const unit = habit.streakUnit === "weeks" ? "week" : "day"
  return (
    <Panel className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-inset text-ink-2">
          <Icon icon={habitIcon(habit.name)} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-medium text-ink">{habit.name}</h3>
          <p className="mt-0.5 flex items-center gap-2 text-[13px] text-ink-3">
            <span className="whitespace-nowrap">{habit.weekTarget >= DAILY ? "Every day" : `${count(habit.weekTarget)} times a week`}</span>
            {habit.streak > 0 ? <Streak habit={habit} /> : <span className="truncate">no streak yet</span>}
          </p>
        </div>
        {onArchive !== undefined && (
          <Hint label={`Archive ${habit.name}`}>
            <Button variant="ghost" size="icon" onClick={() => onArchive(habit)} aria-label={`Archive ${habit.name}`} disabled={pending}>
              <Icon icon={Archive} size={16} />
            </Button>
          </Hint>
        )}
        <span className="text-[13px] text-ink-3 max-[359px]:hidden">Today</span>
        <Check size="lg" checked={habit.doneToday} onChange={(done) => toggleHabit(habit, done)} label={`${habit.name}, today`} disabled={pending} />
      </div>

      <dl className="grid grid-cols-3 gap-3 border-t border-line pt-3">
        <Figure label="This week" value={habit.weekDone} total={habit.weekTarget} note={weekNote(habit)} />
        <Figure label="This month" value={habit.monthDone} total={habit.monthTarget} note={monthPace(habit)} />
        {habit.bestStreak > 0 ? (
          <Figure label="Best streak" value={habit.bestStreak} note={habit.bestStreak === 1 ? unit : `${unit}s`} />
        ) : (
          <div className="min-w-0">
            <dt className="text-xs text-ink-3">Best streak</dt>
            <dd className="mt-0.5 text-sm text-ink-2">None yet</dd>
          </div>
        )}
      </dl>

      <HabitHeatmap habit={habit} today={today} />
    </Panel>
  )
}
