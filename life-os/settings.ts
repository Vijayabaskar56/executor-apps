// The choices made on the Settings page, kept in the `setting` table as key/value text.
import type { MutationContext, QueryContext } from "apps"

type ReadSql = QueryContext["sql"]
type WriteSql = MutationContext["sql"]

export type TaskApp = "ticktick" | "todoist"

export type Settings = {
  timezone?: string
  taskApp?: TaskApp
  goalsList?: { id: string; name: string }
  monthList?: { id: string; name: string }
  weekList?: { id: string; name: string }
}

const keys = ["timezone", "taskApp", "goalsList", "monthList", "weekList"] as const

export const readSettings = (sql: ReadSql): Settings => {
  const rows = sql.exec<{ key: string; value: string }>("SELECT key, value FROM setting").toArray()
  const value = (key: (typeof keys)[number]) => rows.find((row) => row.key === key)?.value
  const list = (key: "goalsList" | "monthList" | "weekList") => {
    const text = value(key)
    if (text === undefined) return undefined
    const parsed = JSON.parse(text) as { id?: unknown; name?: unknown }
    return typeof parsed.id === "string" && typeof parsed.name === "string" ? { id: parsed.id, name: parsed.name } : undefined
  }
  const taskApp = value("taskApp")
  return {
    timezone: value("timezone"),
    taskApp: taskApp === "ticktick" || taskApp === "todoist" ? taskApp : undefined,
    goalsList: list("goalsList"),
    monthList: list("monthList"),
    weekList: list("weekList"),
  }
}

/** Replace every setting at once; a list left out is cleared. */
export const writeSettings = (sql: WriteSql, settings: Required<Pick<Settings, "timezone" | "taskApp" | "goalsList">> & Settings) => {
  const now = Date.now()
  sql.transaction(() => {
    for (const key of keys) {
      const value = settings[key]
      if (value === undefined) sql.exec("DELETE FROM setting WHERE key = ?", key)
      else
        sql.exec(
          "INSERT INTO setting (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
          key,
          typeof value === "string" ? value : JSON.stringify(value),
          now,
        )
    }
  })
}

/** The timezone days are counted in: the saved one, else UTC until Settings is saved. */
export const timezoneOf = (settings: Settings) => settings.timezone ?? "UTC"
