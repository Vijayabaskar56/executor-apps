// TickTick through its MCP server (mcp.ticktick.com), for tasks and for habits.
import { dayOfInstant, offsetOf } from "../dates.ts"
import { type CallTool, isObject, type Json } from "./mcp.ts"
import type { HabitSource, SourceHabit, SourceTask, TaskSource } from "./types.ts"

const DONE = 2
const WONT_DO = -1

type Raw = {
  id: string
  projectId?: string
  title: string
  parentId?: string | null
  childIds?: string[] | null
  dueDate?: string | null
  isAllDay?: boolean | null
  status?: number
  repeatFlag?: string | null
}

const rawTasks = (value: unknown): Raw[] => {
  const tasks = isObject(value) ? value.tasks : value
  return Array.isArray(tasks)
    ? tasks.filter((task): task is Raw => isObject(task) && typeof task.id === "string" && typeof task.title === "string")
    : []
}

/** TickTick writes offsets as +0530; Date.parse wants +05:30. */
const instant = (value: string) => value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")

/**
 * The day a task is due. An all-day date is midnight in the zone TickTick wrote it in, so its
 * date part is the day; a timed one is converted to the user's zone.
 */
const dueDay = (task: Raw, timezone: string) => {
  if (typeof task.dueDate !== "string" || task.dueDate.length < 10) return undefined
  return task.isAllDay === false ? dayOfInstant(instant(task.dueDate), timezone) : task.dueDate.slice(0, 10)
}

const toTask = (task: Raw, listId: string, timezone: string): SourceTask => ({
  id: task.id,
  listId: task.projectId ?? listId,
  title: task.title,
  parentId: task.parentId ?? undefined,
  due: dueDay(task, timezone),
  done: task.status === DONE || task.status === WONT_DO,
  recurring: typeof task.repeatFlag === "string" && task.repeatFlag !== "",
})

export const ticktickTasks = (call: CallTool, timezone: string): TaskSource => {
  const task = async (taskId: string) => {
    try {
      const raw = await call("get_task_by_id", { task_id: taskId })
      return isObject(raw) && typeof raw.id === "string" && typeof raw.title === "string"
        ? toTask(raw as Raw, typeof raw.projectId === "string" ? raw.projectId : "", timezone)
        : undefined
    } catch {
      return undefined // deleted, or not the user's
    }
  }
  return {
    kind: "ticktick",
    async lists() {
      const value = await call("list_projects", {})
      const projects = Array.isArray(value) ? value : isObject(value) && Array.isArray(value.projects) ? value.projects : []
      return projects
        .filter((project): project is Json => isObject(project) && typeof project.id === "string" && typeof project.name === "string")
        .filter((project) => project.closed !== true && (project.kind === undefined || project.kind === "TASK"))
        .map((project) => ({ id: project.id as string, name: project.name as string }))
    },
    async tasks(listId) {
      const open = rawTasks(await call("get_project_with_undone_tasks", { project_id: listId }))
      const openIds = new Set(open.map((item) => item.id))
      // An open task keeps its completed children in `childIds`; only the undone list leaves them out.
      const missing = open.flatMap((item) => (item.childIds ?? []).filter((id) => !openIds.has(id)))
      const closed = await Promise.all(missing.map(task))
      return [
        ...open.map((item) => toTask(item, listId, timezone)),
        ...closed.filter((item): item is SourceTask => item !== undefined && item.done),
      ]
    },
    task,
    async setDone(item, done) {
      if (done) await call("complete_task", { project_id: item.listId, task_id: item.id })
      else await call("update_task", { task_id: item.id, task: { projectId: item.listId, status: 0 } })
    },
    async add(listId, title, due) {
      const offset = offsetOf(timezone, due ? new Date(`${due}T12:00:00Z`) : new Date()).replace(":", "")
      const dates = due === undefined ? {} : { dueDate: `${due}T00:00:00${offset}`, startDate: `${due}T00:00:00${offset}`, isAllDay: true }
      const created = await call("create_task", { task: { title, projectId: listId, timeZone: timezone, ...dates } })
      if (!isObject(created) || typeof created.id !== "string") throw new Error("TickTick did not return the new task.")
      return { id: created.id, listId, title, due, done: false, recurring: false }
    },
  }
}

type Habit = { id: string; name: string; status?: number; repeatRule?: string | null }
type CheckinLog = { habitId: string; checkins?: { stamp: number; status?: number }[] | null }

/** Times a week a habit asks for: `TT_TIMES=4`, else the BYDAY count, else daily. */
const weeklyTarget = (rule: string | null | undefined) => {
  const times = /TT_TIMES=(\d+)/.exec(rule ?? "")
  if (times) return Math.min(7, Number(times[1]))
  const days = /BYDAY=([A-Z,]+)/.exec(rule ?? "")
  return days ? days[1].split(",").length : 7
}

const stamp = (day: string) => Number(day.replaceAll("-", ""))
const dayOfStamp = (value: number) => {
  const text = String(value)
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
}
const nextDay = (day: string) => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10)

const activeHabits = async (call: CallTool) => {
  const value = await call("list_habits", {})
  return (Array.isArray(value) ? value : []).filter(
    (habit): habit is Habit => isObject(habit) && typeof habit.id === "string" && typeof habit.name === "string" && habit.status === 0,
  )
}

export const ticktickHabits = (call: CallTool, timezone: string): HabitSource => ({
  kind: "ticktick",
  async habits(from, to): Promise<SourceHabit[]> {
    const habits = await activeHabits(call)
    if (habits.length === 0) return []
    const logs = await call("get_habit_checkins", {
      habit_ids: habits.map((habit) => habit.id),
      from_stamp: stamp(from),
      // The end of the range is exclusive.
      to_stamp: stamp(nextDay(to)),
      client_timezone: timezone,
    })
    const byHabit = new Map(
      (Array.isArray(logs) ? logs : [])
        .filter((log): log is CheckinLog => isObject(log) && typeof log.habitId === "string")
        .map((log) => [
          log.habitId,
          new Set((log.checkins ?? []).filter((checkin) => checkin.status === DONE).map((checkin) => dayOfStamp(checkin.stamp))),
        ]),
    )
    return habits.map((habit) => ({
      id: habit.id,
      name: habit.name,
      perWeek: weeklyTarget(habit.repeatRule),
      doneDays: byHabit.get(habit.id) ?? new Set(),
    }))
  },
  async setDay(habitId, day, done) {
    const habits = await activeHabits(call)
    if (!habits.some((habit) => habit.id === habitId)) throw new Error("That is not one of your active TickTick habits.")
    const now = new Date().toISOString()
    // TickTick keeps one check-in per day, so this is safe to repeat.
    await call("upsert_habit_checkins", {
      habit_id: habitId,
      checkin_data: { stamp: stamp(day), status: done ? DONE : 0, value: done ? 1 : 0, goal: 1, time: now, opTime: now },
      client_timezone: timezone,
    })
  },
})
