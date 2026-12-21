// The page's only link to the Personal OS server. Vite swaps this file for backend.fixture.ts in
// `--mode fixtures`, so both must export the same names (backend.fixture.ts checks that).

import { array } from "apps"
import { createAppClient, mutationReference, queryReference } from "apps/client"
import { useAppQuery } from "apps/react"
import { useState, useSyncExternalStore } from "react"
import type {
  dashboardAddTask,
  dashboardHealth,
  dashboardLogBody,
  dashboardPlan,
  dashboardSetHabit,
  dashboardSetTaskDone,
  dashboardVitals,
  habitsAdd,
  habitsArchive,
  setupGet,
  setupLists,
  setupSave,
} from "../../../index.ts"
import { AddedTask, AppHabit, Done, Health, List, Plan, type SaveSetup, Setup, Vitals } from "../../../schema.ts"
import {
  type HabitChange,
  type NewHabit,
  type NewTask,
  type Removed,
  type TaskChange,
  withHabit,
  withNewHabit,
  withNewTask,
  withoutHabit,
  withTaskDone,
} from "./project.ts"

export interface QueryState<Data> {
  /** The latest good answer; stays while a newer one loads. */
  data: Data | undefined
  pending: boolean
  error: string | undefined
}

export interface Queries {
  setup: QueryState<Setup>
  plan: QueryState<Plan>
  vitals: QueryState<Vitals>
  health: QueryState<Health>
}

export interface BodyEntry {
  day?: string
  weightKg?: number
  sleepHours?: number
  restingHr?: number
  note?: string
}

export type TaskApp = "ticktick" | "todoist"

/** A year of health in one read; the Health page cuts shorter ranges from it. */
const HEALTH_DAYS = 365

const client = createAppClient()

const setupAtom = client.queryAtom(queryReference<typeof setupGet>("setup.get"), {}, Setup)
const planReference = queryReference<typeof dashboardPlan>("dashboard.plan")
const vitalsAtom = client.queryAtom(queryReference<typeof dashboardVitals>("dashboard.vitals"), {}, Vitals)
const healthAtom = client.queryAtom(queryReference<typeof dashboardHealth>("dashboard.health"), { days: HEALTH_DAYS }, Health)
const listsReference = queryReference<typeof setupLists>("setup.lists")

// The plan comes from the task app, which cannot tell the server when it changes. A new
// `refresh` number is a new query, and that is what makes the server read the task app again.
let refreshCount = 0
const refreshListeners = new Set<() => void>()
const planAtoms = new Map<number, ReturnType<typeof planAtomFor>>()

function planAtomFor(refresh: number) {
  return client.queryAtom(planReference, { refresh }, Plan)
}

function currentPlanAtom(refresh: number) {
  const existing = planAtoms.get(refresh)
  if (existing) return existing
  const atom = planAtomFor(refresh)
  planAtoms.set(refresh, atom)
  return atom
}

const subscribeToRefresh = (listener: () => void) => {
  refreshListeners.add(listener)
  return () => refreshListeners.delete(listener)
}

/** Reads the task app again, for changes made in the task app while this page was open. */
export function refreshPlan() {
  refreshCount += 1
  for (const listener of refreshListeners) listener()
}

/**
 * Reads the setup again after the user links an account in Executor. `setup.get` takes no input
 * to vary, so a fresh read means a fresh page; Executor also reloads open pages on its own when
 * an account is activated.
 */
export function refreshSetup() {
  window.location.reload()
}

/** Keeps the last answer on screen while a refresh or reconnect is loading. */
function useLastGood<Data>(result: QueryState<Data>): QueryState<Data> {
  const [last, setLast] = useState(result.data)
  if (result.data !== undefined && result.data !== last) setLast(result.data)
  return { data: result.data ?? last, pending: result.pending, error: result.error }
}

/**
 * Opens every query the page uses. Call it once, at the root: each call owns its own connection,
 * and a tap is only shown at once on queries that are open.
 */
export function useQueries(): Queries {
  const refresh = useSyncExternalStore(subscribeToRefresh, () => refreshCount)
  return {
    setup: useLastGood(useAppQuery(setupAtom)),
    plan: useLastGood(useAppQuery(currentPlanAtom(refresh))),
    vitals: useLastGood(useAppQuery(vitalsAtom)),
    health: useLastGood(useAppQuery(healthAtom)),
  }
}

const listAtoms = new Map<TaskApp, ReturnType<typeof listAtomFor>>()

function listAtomFor(taskApp: TaskApp) {
  return client.queryAtom(listsReference, { taskApp }, array(List))
}

/** The lists (TickTick) or projects (Todoist) Settings can choose from. Only for a linked app: the server refuses others. */
export function useLists(taskApp: TaskApp): QueryState<List[]> {
  const atom = listAtoms.get(taskApp) ?? listAtomFor(taskApp)
  listAtoms.set(taskApp, atom)
  const result = useAppQuery(atom)
  return { data: result.data === undefined ? undefined : [...result.data], pending: result.pending, error: result.error }
}

type OptimisticStore = Parameters<Parameters<ReturnType<typeof client.mutation>["withOptimisticUpdate"]>[0]>[0]

/** Applies a change to every open plan query, whatever `refresh` it was opened with. */
function projectPlan(store: OptimisticStore, change: (plan: Plan) => Plan) {
  for (const query of store.getAllQueries(planReference)) {
    if (query.value !== undefined) store.setQuery(planReference, query.input, change(query.value))
  }
}

// Undo has to put a completed task back where it was; the server only returns it a second later.
const removedTasks = new Map<string, Removed>()

/** Remember where a task sits before completing it, so reopening it can restore the row at once. */
export function rememberRemoved(taskId: string, removed: Removed | undefined) {
  if (removed) removedTasks.set(taskId, removed)
}

export const setHabit: (change: HabitChange) => Promise<unknown> = client
  .mutation(mutationReference<typeof dashboardSetHabit>("dashboard.setHabit"), Done)
  .withOptimisticUpdate((store, change) => {
    projectPlan(store, (plan) => withHabit(plan, { ...change, day: change.day ?? undefined }))
  })

export const setTaskDone: (change: TaskChange) => Promise<unknown> = client
  .mutation(mutationReference<typeof dashboardSetTaskDone>("dashboard.setTaskDone"), Done)
  .withOptimisticUpdate((store, change) => {
    projectPlan(store, (plan) => withTaskDone(plan, change, removedTasks.get(change.taskId)))
  })

/** Adds a task to the week list chosen in Settings. */
export const addTask: (task: NewTask) => Promise<unknown> = client
  .mutation(mutationReference<typeof dashboardAddTask>("dashboard.addTask"), AddedTask)
  .withOptimisticUpdate((store, task) => {
    projectPlan(store, (plan) => withNewTask(plan, { title: task.title, due: task.due ?? undefined }))
  })

// The health query reads the body log itself, so it shows the new entry without help from here.
export const logBody: (entry: BodyEntry) => Promise<unknown> = client.mutation(
  mutationReference<typeof dashboardLogBody>("dashboard.logBody"),
  Done,
)

const addHabitMutation = client
  .mutation(mutationReference<typeof habitsAdd>("habits.add"), AppHabit)
  .withOptimisticUpdate((store, habit) => {
    projectPlan(store, (plan) => withNewHabit(plan, { name: habit.name, perWeek: habit.perWeek ?? undefined }))
  })

const archiveHabitMutation = client
  .mutation(mutationReference<typeof habitsArchive>("habits.archive"), Done)
  .withOptimisticUpdate((store, input) => {
    projectPlan(store, (plan) => withoutHabit(plan, input.habitId))
  })

const saveSetupMutation = client.mutation(mutationReference<typeof setupSave>("setup.save"), Setup)

// The plan is built from the task app, so after a change to what it reads, read it again
// rather than wait for the next reconnect.

/** Adds a habit Personal OS keeps itself. */
export async function addHabit(habit: NewHabit): Promise<unknown> {
  const added = await addHabitMutation(habit.perWeek === undefined ? { name: habit.name } : { name: habit.name, perWeek: habit.perWeek })
  refreshPlan()
  return added
}

/** Stops showing one of Personal OS's own habits; its history stays on the server. */
export async function archiveHabit(habitId: string): Promise<unknown> {
  const archived = await archiveHabitMutation({ habitId })
  refreshPlan()
  return archived
}

/** Saves Settings, then reads the plan with the new lists. */
export async function saveSetup(choice: SaveSetup): Promise<Setup> {
  const saved = await saveSetupMutation(choice)
  refreshPlan()
  return saved
}
