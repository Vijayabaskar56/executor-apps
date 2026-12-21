// Habits Personal OS keeps itself, for people whose task app has none (Todoist).
import type { MutationContext, QueryContext } from "apps"
import type { HabitSource } from "./types.ts"

type ReadSql = QueryContext["sql"]
type WriteSql = MutationContext["sql"]

/** The app's habits. Pass `write` from a mutation to change a day; a query only reads. */
export const appHabits = (read: ReadSql, write?: WriteSql): HabitSource => ({
  kind: "app",
  async habits(from, to) {
    const habits = read
      .exec<{ id: string; name: string; per_week: number }>(
        "SELECT id, name, per_week FROM habit WHERE archived = 0 ORDER BY sort, created_at",
      )
      .toArray()
    const checkins = read
      .exec<{ habit_id: string; day: string }>("SELECT habit_id, day FROM habit_checkin WHERE day >= ? AND day <= ?", from, to)
      .toArray()
    return habits.map((habit) => ({
      id: habit.id,
      name: habit.name,
      perWeek: habit.per_week,
      doneDays: new Set(checkins.filter((checkin) => checkin.habit_id === habit.id).map((checkin) => checkin.day)),
    }))
  },
  async setDay(habitId, day, done) {
    if (write === undefined) throw new Error("Habits change only from a mutation.")
    const known = write.exec<{ id: string }>("SELECT id FROM habit WHERE id = ? AND archived = 0", habitId).toArray()
    if (known.length === 0) throw new Error("That is not one of your habits.")
    if (done) write.exec("INSERT OR IGNORE INTO habit_checkin (habit_id, day) VALUES (?, ?)", habitId, day)
    else write.exec("DELETE FROM habit_checkin WHERE habit_id = ? AND day = ?", habitId, day)
  },
})

export const addAppHabit = (sql: WriteSql, name: string, perWeek: number) => {
  const id = `habit_${crypto.randomUUID()}`
  const sort = sql.exec<{ next: number }>("SELECT coalesce(max(sort), 0) + 1 AS next FROM habit").one().next
  sql.exec(
    "INSERT INTO habit (id, name, per_week, sort, archived, created_at) VALUES (?, ?, ?, ?, 0, ?)",
    id,
    name,
    perWeek,
    sort,
    Date.now(),
  )
  return { id, name, perWeek }
}

/** Hide a habit. Its check-ins stay, so restoring it later would bring its history back. */
export const archiveAppHabit = (sql: WriteSql, habitId: string) => {
  sql.exec("UPDATE habit SET archived = 1 WHERE id = ?", habitId)
}
