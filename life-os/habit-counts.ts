// Shared by the server (dashboard.ts) and the dashboard page, which re-counts a habit the moment
// the user ticks it, before TickTick has answered. Keep it free of imports so the page can bundle it.

/** Weeks of habit check-ins the plan carries, for the heatmap and streaks. */
export const HABIT_HISTORY_WEEKS = 16
/** A habit can be ticked or unticked this many days back, never ahead. */
export const HABIT_EDIT_DAYS = 7

/** The longest run of true values, and the run that reaches the end (a false last value does not break it). */
export const streaks = (values: readonly boolean[]) => {
  let best = 0
  let run = 0
  for (const value of values) {
    run = value ? run + 1 : 0
    best = Math.max(best, run)
  }
  const closed = values.at(-1) === false ? values.slice(0, -1) : values
  let current = 0
  for (let index = closed.length - 1; index >= 0 && closed[index]; index--) current++
  return { current, best }
}

/**
 * Everything the dashboard shows about a habit that follows from its check-ins.
 * `history` has one value per day, starts on a Monday and ends today.
 */
export const habitCounts = (history: readonly boolean[], perWeek: number, dayOfMonth: number) => {
  const thisWeek = history.slice(Math.floor((history.length - 1) / 7) * 7)
  const isDaily = perWeek >= 7
  // A habit asked for a few times a week keeps its streak in weeks that met the target.
  const weeksMet = Array.from({ length: Math.ceil(history.length / 7) }, (_, week) =>
    history.slice(week * 7, week * 7 + 7).filter(Boolean).length >= perWeek,
  )
  const streak = streaks(isDaily ? history : weeksMet)
  return {
    week: Array.from({ length: 7 }, (_, index) => thisWeek[index] ?? false),
    weekDone: thisWeek.filter(Boolean).length,
    monthDone: history.slice(Math.max(0, history.length - dayOfMonth)).filter(Boolean).length,
    doneToday: history.at(-1) ?? false,
    streak: streak.current,
    bestStreak: streak.best,
    streakUnit: isDaily ? "days" : "weeks",
  }
}
