// Todoist through its REST API v1 (developer.todoist.com/api/v1), for tasks.
import type { QueryContext } from "apps"
import { DAY_MS, dayOfInstant, isDay } from "../dates.ts"
import { isObject, type Json } from "./mcp.ts"
import type { SourceTask, TaskSource } from "./types.ts"

const BASE_URL = "https://api.todoist.com"
/** The documented page size maximum. */
const PAGE_LIMIT = 200
/**
 * Completed tasks can only be listed by completion date, at most 3 months per request. Progress
 * looks back over this many consecutive windows (about a year), so steps done earlier do not count.
 */
const COMPLETED_WINDOW_DAYS = 89
const COMPLETED_WINDOWS = 4
/** Pages per window when searching all completed tasks for one id; keeps the lookup bounded. */
const SEARCH_PAGES_PER_WINDOW = 5
const ERROR_BODY_CHARS = 200

type Raw = {
  id: string
  project_id?: string
  content: string
  parent_id?: string | null
  due?: unknown
  checked?: boolean
  completed_at?: string | null
  is_deleted?: boolean
}

class TodoistError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const isRaw = (value: unknown): value is Raw => isObject(value) && typeof value.id === "string" && typeof value.content === "string"

/** A trailing Z or offset marks a fixed-zone due; without one the time is floating, already local. */
const HAS_ZONE = /(Z|[+-]\d{2}:\d{2})$/

/**
 * The day a task is due. v1 puts every kind in `date`: a day, a floating local time, or a UTC
 * instant. `datetime` is the older REST shape, read in case it appears.
 */
const dueDay = (due: unknown, timezone: string) => {
  if (!isObject(due)) return undefined
  const value = typeof due.datetime === "string" ? due.datetime : due.date
  if (typeof value !== "string" || !isDay(value.slice(0, 10))) return undefined
  if (!HAS_ZONE.test(value)) return value.slice(0, 10)
  // Todoist writes microseconds; trim to milliseconds so every runtime parses it.
  return dayOfInstant(value.replace(/(\.\d{3})\d+/, "$1"), timezone)
}

const toTask = (task: Raw, listId: string, timezone: string, done?: boolean): SourceTask => ({
  id: task.id,
  listId: task.project_id ?? listId,
  title: task.content,
  parentId: task.parent_id ?? undefined,
  due: dueDay(task.due, timezone),
  // The completed endpoints can report `checked: false` beside a `completed_at`.
  done: done ?? (task.checked === true || typeof task.completed_at === "string"),
  recurring: isObject(task.due) && task.due.is_recurring === true,
})

/** Completion windows from now backwards, newest first, sharing their edges. */
const completedWindows = () => {
  const now = Date.now()
  return Array.from({ length: COMPLETED_WINDOWS }, (_, index) => ({
    since: new Date(now - (index + 1) * COMPLETED_WINDOW_DAYS * DAY_MS).toISOString(),
    until: new Date(now - index * COMPLETED_WINDOW_DAYS * DAY_MS).toISOString(),
  }))
}

export const todoistTasks = (
  options: { token: string; fetch: QueryContext["fetch"]; signal: AbortSignal; timezone: string },
): TaskSource => {
  const { timezone } = options

  const request = async (method: "GET" | "POST", path: string, params: Record<string, string> = {}, body?: Json) => {
    const url = new URL(path, BASE_URL)
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
    const response = await options.fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${options.token}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: options.signal,
    })
    const text = await response.text()
    if (!response.ok) {
      throw new TodoistError(`Todoist ${method} ${path} failed with ${response.status}: ${text.slice(0, ERROR_BODY_CHARS)}`, response.status)
    }
    // close and reopen answer with an empty body.
    return text === "" ? undefined : (JSON.parse(text) as unknown)
  }

  /** Every item of a paginated list. Lists answer in `results`, completed tasks in `items`. */
  const paged = async (path: string, key: "results" | "items", params: Record<string, string>, maxPages = Infinity) => {
    const all: unknown[] = []
    let cursor: string | undefined
    for (let page = 0; page < maxPages; page++) {
      const response = await request("GET", path, { ...params, limit: String(PAGE_LIMIT), ...(cursor ? { cursor } : {}) })
      if (!isObject(response)) break
      const items = response[key]
      if (Array.isArray(items)) all.push(...items)
      // The last page sends `next_cursor: null`, or leaves it out on the completed endpoints.
      if (typeof response.next_cursor !== "string" || response.next_cursor === "") break
      cursor = response.next_cursor
    }
    return all
  }

  const completed = (params: Record<string, string>, window: { since: string; until: string }, maxPages?: number) =>
    paged("/api/v1/tasks/completed/by_completion_date", "items", { ...params, ...window }, maxPages)

  const taskPath = (taskId: string) => `/api/v1/tasks/${encodeURIComponent(taskId)}`

  return {
    kind: "todoist",
    async lists() {
      const projects = await paged("/api/v1/projects", "results", {})
      return projects
        .filter((project): project is Json => isObject(project) && typeof project.id === "string" && typeof project.name === "string")
        .filter((project) => project.is_archived !== true && project.is_deleted !== true)
        .map((project) => ({ id: project.id as string, name: project.name as string }))
    },
    async tasks(listId) {
      const [active, ...done] = await Promise.all([
        paged("/api/v1/tasks", "results", { project_id: listId }),
        // Done steps only add progress. If Todoist refuses the completed-tasks endpoint (a plan
        // without it, or a window it rejects), show the open tasks rather than no dashboard.
        ...completedWindows().map((window) =>
          completed({ project_id: listId }, window).catch((error: unknown) => {
            if (error instanceof TodoistError && error.status >= 400 && error.status < 500 && error.status !== 401) return []
            throw error
          }),
        ),
      ])
      const open = active.filter(isRaw).filter((task) => task.is_deleted !== true)
      const openIds = new Set(open.map((task) => task.id))
      // One request per window for the whole project, rather than one per open parent.
      const doneSteps = new Map<string, SourceTask>()
      for (const task of done.flat().filter(isRaw)) {
        const isStepOfOpenTask = typeof task.parent_id === "string" && openIds.has(task.parent_id)
        if (isStepOfOpenTask && !openIds.has(task.id) && task.is_deleted !== true) doneSteps.set(task.id, toTask(task, listId, timezone, true))
      }
      return [...open.map((task) => toTask(task, listId, timezone)), ...doneSteps.values()]
    },
    async task(taskId) {
      try {
        const found = await request("GET", taskPath(taskId))
        if (!isRaw(found) || found.is_deleted === true) return undefined
        return toTask(found, "", timezone)
      } catch (error) {
        if (!(error instanceof TodoistError && error.status === 404)) throw error
      }
      // The single-task endpoint is documented for active tasks only, so look in recent completions.
      for (const window of completedWindows()) {
        const items = await completed({}, window, SEARCH_PAGES_PER_WINDOW)
        const match = items.filter(isRaw).find((task) => task.id === taskId)
        if (match) return match.is_deleted === true ? undefined : toTask(match, "", timezone, true)
      }
      return undefined
    },
    async setDone(task, done) {
      await request("POST", `${taskPath(task.id)}/${done ? "close" : "reopen"}`)
    },
    async add(listId, title, due) {
      const created = await request("POST", "/api/v1/tasks", {}, {
        content: title,
        project_id: listId,
        ...(due === undefined ? {} : { due_date: due }),
      })
      if (!isRaw(created)) throw new Error("Todoist did not return the new task.")
      return toTask(created, listId, timezone)
    },
  }
}
