// Stands in for backend.live.ts under `vite --mode fixtures`, so the page can be built and
// checked without Executor. It reads saved query results from /__fixtures, which serves the
// invented demo in web/demo/ (or the folder in LIFE_OS_FIXTURES), and keeps every change in
// memory. `?demo=<folder>` picks a demo variant, such as `?demo=first-run`. A title or habit
// containing "fail" is refused, to show the error path.

import { useSyncExternalStore } from "react"
import type { Health, List, Plan, SaveSetup, Setup, Vitals } from "../../../schema.ts"
import type { BodyEntry, Queries, QueryState, TaskApp } from "./backend.live.ts"
import {
  type HabitChange,
  isPending,
  type NewHabit,
  type NewTask,
  pendingId,
  type Removed,
  type TaskChange,
  withHabit,
  withNewHabit,
  withNewTask,
  withoutHabit,
  withTaskDone,
} from "./project.ts"

export type { BodyEntry, Queries, QueryState, TaskApp }

const FAKE_SERVER_MS = 600

const variant = new URLSearchParams(window.location.search).get("demo")
const fixtureUrl = (name: string, folder = variant) => `/__fixtures/${folder === null ? "" : `${folder}/`}${name}.json`

const loading = <Data>(): QueryState<Data> => ({ data: undefined, pending: true, error: undefined })
const failed = <Data>(error: string): QueryState<Data> => ({ data: undefined, pending: false, error })

let queries: Queries = { setup: loading(), plan: loading(), vitals: loading(), health: loading() }
let lists: Record<TaskApp, QueryState<List[]>> = { ticktick: loading(), todoist: loading() }
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

function update(next: Partial<Queries>) {
  queries = { ...queries, ...next }
  notify()
}

async function read<Data>(url: string): Promise<QueryState<Data>> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`No fixture at ${url} (HTTP ${response.status})`)
    const data = (await response.json()) as Data
    return { data, pending: false, error: undefined }
  } catch (error) {
    return failed(error instanceof Error ? error.message : String(error))
  }
}

/** The plan as the server answers it: refused, with the server's words, until Settings is saved. */
async function loadPlan(folder: string | null) {
  if (queries.setup.data?.ready === false) return update({ plan: failed("Choose your goals list in Settings first.") })
  update({ plan: await read<Plan>(fixtureUrl("plan", folder)) })
}

async function start() {
  const [setup, vitals, health] = await Promise.all([
    read<Setup>(fixtureUrl("setup")),
    read<Vitals>(fixtureUrl("vitals")),
    read<Health>(fixtureUrl("health")),
  ])
  update({ setup, vitals, health })
  await loadPlan(variant)
}

void start()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useQueries(): Queries {
  return useSyncExternalStore(subscribe, () => queries)
}

const requested = new Set<TaskApp>()

export function useLists(taskApp: TaskApp): QueryState<List[]> {
  if (!requested.has(taskApp)) {
    requested.add(taskApp)
    void read<List[]>(fixtureUrl(`lists-${taskApp}`)).then((state) => {
      lists = { ...lists, [taskApp]: state }
      notify()
    })
  }
  return useSyncExternalStore(subscribe, () => lists[taskApp])
}

export function refreshPlan() {
  update({ plan: { ...queries.plan, pending: true } })
  setTimeout(() => update({ plan: { ...queries.plan, pending: false } }), FAKE_SERVER_MS)
}

/** Fixtures have no accounts to link, so a refresh reads the same setup again. */
export function refreshSetup() {
  update({ setup: { ...queries.setup, pending: true } })
  setTimeout(() => update({ setup: { ...queries.setup, pending: false } }), FAKE_SERVER_MS)
}

const removedTasks = new Map<string, Removed>()

export function rememberRemoved(taskId: string, removed: Removed | undefined) {
  if (removed) removedTasks.set(taskId, removed)
}

const wait = () => new Promise((resolve) => setTimeout(resolve, FAKE_SERVER_MS))

/**
 * Shows the change at once, then either keeps it (with `settle` applied, as the server's next
 * read would) or takes it back the way a refused write would.
 */
async function change(apply: (plan: Plan) => Plan, shouldFail: boolean, settle: (plan: Plan) => Plan = (plan) => plan) {
  const before = queries.plan.data
  if (before === undefined) throw new Error("The plan has not loaded.")
  update({ plan: { ...queries.plan, data: apply(before) } })
  await wait()
  const current = queries.plan.data ?? before
  if (shouldFail) {
    update({ plan: { ...queries.plan, data: before } })
    throw new Error("The task app refused the change (fixture).")
  }
  update({ plan: { ...queries.plan, data: settle(current) } })
  return { ok: true }
}

const fails = (text: string | undefined) => text?.toLowerCase().includes("fail") ?? false

let nextId = 1
/** The id the server would give a new task or habit, in place of the pending one. */
const withRealId = <Item extends { id: string }>(items: readonly Item[], pending: string) =>
  items.map((item) => (item.id === pending ? { ...item, id: `demo-${nextId++}` } : item))

export const setHabit = (input: HabitChange) =>
  change((plan) => withHabit(plan, input), fails(queries.plan.data?.habits.find((habit) => habit.id === input.habitId)?.name))

export const setTaskDone = (input: TaskChange) => change((plan) => withTaskDone(plan, input, removedTasks.get(input.taskId)), false)

export const addTask = (task: NewTask) =>
  change(
    (plan) => withNewTask(plan, task),
    fails(task.title),
    (plan) => ({ ...plan, weekTasks: withRealId(plan.weekTasks, pendingId(task.title)) }),
  )

export const addHabit = (habit: NewHabit) =>
  change(
    (plan) => withNewHabit(plan, habit),
    fails(habit.name),
    (plan) => ({ ...plan, habits: withRealId(plan.habits, pendingId(habit.name)) }),
  )

export const archiveHabit = (habitId: string) => change((plan) => withoutHabit(plan, habitId), isPending(habitId))

export async function logBody(entry: BodyEntry): Promise<unknown> {
  const health = queries.health.data
  const kg = entry.weightKg
  if (health !== undefined && kg !== undefined) {
    const day = entry.day ?? health.today
    const weights = [...health.weights.filter((weight) => weight.day !== day), { day, kg }].sort((a, b) => a.day.localeCompare(b.day))
    update({ health: { ...queries.health, data: { ...health, weights } satisfies Health } })
  }
  await wait()
  return { ok: true }
}

/** Saves the choice the way setup.save does, then loads the default demo's plan as the new lists' read. */
export async function saveSetup(choice: SaveSetup): Promise<Setup> {
  const setup = queries.setup.data
  if (setup === undefined) throw new Error("Settings have not loaded.")
  await wait()
  const taskApp = choice.taskApp === "todoist" ? "todoist" : "ticktick"
  const known = lists[taskApp].data ?? []
  const pick = (id: string | undefined) => known.find((list) => list.id === id)
  const goals = pick(choice.goalsList)
  if (goals === undefined) throw new Error("Choose a goals list.")
  const month = pick(choice.monthList)
  const week = pick(choice.weekList)
  const saved: Setup = {
    ...setup,
    ready: true,
    timezone: choice.timezone,
    taskApp,
    lists: { goals, ...(month === undefined ? {} : { month }), ...(week === undefined ? {} : { week }) },
    habitsFrom: taskApp === "ticktick" ? "ticktick" : "app",
  }
  update({ setup: { data: saved, pending: false, error: undefined } })
  if (queries.plan.data === undefined) await loadPlan(null)
  return saved
}

// tsc resolves @backend to the live file only; this keeps the fixture's exports in step with it.
type LiveBackend = typeof import("./backend.live.ts")
export const fixtureBackend = {
  useQueries,
  useLists,
  refreshPlan,
  refreshSetup,
  rememberRemoved,
  setHabit,
  setTaskDone,
  addTask,
  logBody,
  addHabit,
  archiveHabit,
  saveSetup,
} satisfies LiveBackend
