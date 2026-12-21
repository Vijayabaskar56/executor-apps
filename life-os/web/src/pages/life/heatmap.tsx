import { useState } from "react"
import type { Habit } from "../../../../schema.ts"
import { HABIT_EDIT_DAYS } from "../../../../habit-counts.ts"
import { canEditHabitDay } from "@/components/habit-parts.tsx"
import { toggleHabit } from "@/lib/actions.ts"
import { cn } from "@/lib/cn.ts"
import { addDays, daysBetween, longDay, shortDay, shortMonth, weekday, weekdayName } from "@/lib/format.ts"

const DAYS_A_WEEK = 7
const WEEKDAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"] as const
/** A month label is about three narrow columns wide; a label closer than that to the next one runs into it. */
const LABEL_ROOM = 3
/** The heatmap's first grid column holds the weekday initials. */
const FIRST_WEEK_COLUMN = 2
/** The first grid row holds the month labels. */
const FIRST_DAY_ROW = 2

// Rounder than a chip would look like a dot at phone size, so the corner stays a quarter of the cell at most.
const CELL_SHAPE = "aspect-square rounded-[min(var(--radius-chip),25%)]"

/** Where each month starts along the top: the first week whose Monday falls in it. */
function monthLabels(weekStarts: readonly string[]) {
  const labels = weekStarts.flatMap((start, week) =>
    week > 0 && weekStarts[week - 1]?.slice(0, 7) === start.slice(0, 7) ? [] : [{ week, label: shortMonth(start) }],
  )
  const [first, second] = labels
  if (first !== undefined && second !== undefined && second.week - first.week < LABEL_ROOM) labels.shift()
  return labels
}

const position = (index: number) => ({
  gridColumn: Math.floor(index / DAYS_A_WEEK) + FIRST_WEEK_COLUMN,
  gridRow: (index % DAYS_A_WEEK) + FIRST_DAY_ROW,
})

interface DayCellProps {
  habit: Habit
  day: string
  index: number
  done: boolean
  today: string
  onShow: (day: string | undefined) => void
}

/**
 * One day. The blue fill grows from the middle when a day is ticked, so the change is seen where
 * the finger is. Days the server still lets the user change are open, outlined buttons; older days are plain
 * filled cells.
 */
function DayCell({ habit, day, index, done, today, onShow }: DayCellProps) {
  const editable = canEditHabitDay(day, today)
  const name = `${habit.name}, ${weekdayName(day)} ${longDay(day)}`
  const shared = {
    style: position(index),
    onPointerEnter: () => onShow(day),
    className: cn(
      "relative block min-w-0",
      // A day that can still change is an open slot to tap; older days are filled grey.
      editable ? "bg-transparent" : "bg-heat-0",
      CELL_SHAPE,
      day === today && "ring-[1.5px] ring-ink-2 ring-offset-[1.5px] ring-offset-surface",
    ),
  }
  const fill = (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-0 rounded-[inherit] bg-heat-2 transition-transform duration-200 ease-out-quart",
        done ? "scale-100" : "scale-0",
      )}
    />
  )
  if (!editable) {
    return (
      <span {...shared} role="img" aria-label={`${name}, ${done ? "done" : "not done"}`}>
        {fill}
      </span>
    )
  }
  return (
    <button
      {...shared}
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={name}
      onFocus={() => onShow(day)}
      onClick={() => toggleHabit(habit, !done, day)}
      className={cn(shared.className, "group transition-[transform,background-color] duration-150 ease-out-quart hover:bg-inset active:scale-90")}
    >
      {/* The outline marks a day that can still change; a ticked day's fill covers it. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 rounded-[inherit] ring-[1.5px] ring-line-strong ring-inset transition-shadow duration-150 group-hover:ring-ink-3"
      />
      {fill}
    </button>
  )
}

/** What the readout line says about one day. */
function describeDay(day: string, done: boolean, today: string) {
  const when = day === today ? "Today" : `${weekday(day)} ${shortDay(day)}`
  const change = canEditHabitDay(day, today) ? ", tap to change" : ""
  return `${when}: ${done ? "done" : "not done"}${change}`
}

/**
 * A habit's last weeks as a grid: weeks run left to right, Monday to Sunday top to bottom. One
 * shared line under it names the day under the pointer or focus, instead of a tooltip per cell.
 */
export function HabitHeatmap({ habit, today }: { habit: Habit; today: string }) {
  const [shown, setShown] = useState<string | undefined>()
  const weeks = Math.ceil(habit.history.length / DAYS_A_WEEK)
  const weekStarts = Array.from({ length: weeks }, (_, week) => addDays(habit.historyStart, week * DAYS_A_WEEK))
  const shownDone = shown === undefined ? undefined : habit.history[daysBetween(habit.historyStart, shown)]

  return (
    <div className="min-w-0">
      <div
        role="group"
        aria-label={`${habit.name}, the last ${weeks} weeks`}
        onPointerLeave={() => setShown(undefined)}
        onBlur={() => setShown(undefined)}
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `14px repeat(${weeks}, minmax(0, 1fr))` }}
      >
        {monthLabels(weekStarts).map(({ week, label }) => {
          // A label spans the columns it needs; the tracks' zero minimum keeps it from widening them.
          // In the last column alone it lines up with the right edge instead of spilling out of the panel.
          const span = Math.min(LABEL_ROOM, weeks - week)
          return (
            <span
              key={label}
              aria-hidden="true"
              style={{ gridColumn: `${week + FIRST_WEEK_COLUMN} / span ${span}`, gridRow: 1 }}
              className={cn("pb-0.5 text-[11px] leading-4 whitespace-nowrap text-ink-3", span === 1 && "text-right")}
            >
              {label}
            </span>
          )
        })}
        {WEEKDAY_INITIALS.map((initial, row) => (
          <span
            key={`${initial}-${row}`}
            aria-hidden="true"
            style={{ gridColumn: 1, gridRow: row + FIRST_DAY_ROW }}
            className="self-center text-[10px] leading-none font-medium text-ink-3"
          >
            {initial}
          </span>
        ))}
        {Array.from({ length: weeks * DAYS_A_WEEK }, (_, index) => {
          const day = addDays(habit.historyStart, index)
          const done = habit.history[index]
          // Days after today are left out; the column ends where the week has got to.
          if (done === undefined) return null
          return <DayCell key={day} habit={habit} day={day} index={index} done={done} today={today} onShow={setShown} />
        })}
      </div>
      <p className="tabular mt-2.5 h-5 truncate text-[13px] text-ink-2">
        {shown !== undefined && shownDone !== undefined
          ? describeDay(shown, shownDone, today)
          : <span className="text-ink-3">Tap any of the last {HABIT_EDIT_DAYS + 1} days to change it</span>}
      </p>
    </div>
  )
}
