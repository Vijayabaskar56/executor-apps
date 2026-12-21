import { Flame } from "lucide-react"
import type { Habit } from "../../../schema.ts"
import { HABIT_EDIT_DAYS } from "../../../habit-counts.ts"
import { toggleHabit } from "@/lib/actions.ts"
import { cn } from "@/lib/cn.ts"
import { addDays, daysBetween, longDay, weekdayName } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"
import { Rolling } from "./ui/number.tsx"

const INITIALS = ["M", "T", "W", "T", "F", "S", "S"] as const

/** Whether the server lets this day's check-in be changed: today or the week before it, never ahead. */
export const canEditHabitDay = (day: string, today: string) => {
  const age = daysBetween(day, today)
  return age >= 0 && age <= HABIT_EDIT_DAYS
}

/**
 * This week's seven days for one habit, Monday first. A filled day was done; today has a ring.
 * Tapping one of the last few days ticks or unticks it.
 */
export function WeekDots({ habit, weekStart, today }: { habit: Habit; weekStart: string; today: string }) {
  return (
    <div className="flex gap-1" role="group" aria-label={`${habit.name}, this week`}>
      {INITIALS.map((initial, index) => {
        const day = addDays(weekStart, index)
        const done = habit.week[index] ?? false
        const isToday = day === today
        return (
          <button
            key={day}
            type="button"
            role="checkbox"
            aria-checked={done}
            aria-label={`${habit.name}, ${weekdayName(day)} ${longDay(day)}`}
            disabled={!canEditHabitDay(day, today)}
            onClick={() => toggleHabit(habit, !done, day)}
            className={cn(
              "relative grid size-6 place-items-center rounded-full text-[10px] font-semibold transition-[background-color,color,transform] duration-150 ease-out-quart before:absolute before:-inset-x-0.5 before:-inset-y-2.5 active:scale-90 disabled:active:scale-100",
              done ? "bg-primary text-on-primary" : "bg-inset text-ink-3 enabled:hover:bg-hover",
              isToday && !done && "ring-[1.5px] ring-ink-3 ring-inset",
              day > today && "opacity-50",
            )}
          >
            {initial}
          </button>
        )
      })}
    </div>
  )
}

/** "3 days" beside a flame, or nothing at all while there is no streak to keep. */
export function Streak({ habit, className }: { habit: Habit; className?: string }) {
  if (habit.streak === 0) return null
  const unit = habit.streakUnit === "weeks" ? "week" : "day"
  return (
    <span className={cn("tabular inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-ink-2", className)}>
      <Icon icon={Flame} size={14} className="text-series-orange" />
      <Rolling value={habit.streak} />
      {habit.streak === 1 ? unit : `${unit}s`}
    </span>
  )
}
