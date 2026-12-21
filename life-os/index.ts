import {
  array,
  boolean,
  defineApp,
  mutation,
  number,
  object,
  query,
  router,
  string,
  type MutationContext,
  type QueryContext,
  type Webhook,
  type WebhookContext,
} from "apps"
import { addDays, dayIn, daysBetween, isDay, isTimezone } from "./dates.ts"
import { HABIT_EDIT_DAYS } from "./habit-counts.ts"
import {
  buildHealth,
  buildVitals,
  ingestAppleHealth,
  ingestHealthConnect,
  lastSent,
  type Ingested,
  type Json,
  sameSecret,
  saveBody,
} from "./health.ts"
import { buildPlan, type Lists, withoutEmoji } from "./plan.ts"
import { hcPhone, iphone, oauthHeaders, ticktick, ticktickUrl, todoist } from "./providers.ts"
import { AddedTask, AppHabit, Done, Health, List, Plan, SaveSetup, Setup, Vitals } from "./schema.ts"
import { readSettings, type Settings, type TaskApp, timezoneOf, writeSettings } from "./settings.ts"
import { addAppHabit, appHabits, archiveAppHabit } from "./sources/app-habits.ts"
import { withMcp } from "./sources/mcp.ts"
import { ticktickHabits, ticktickTasks } from "./sources/ticktick.ts"
import { todoistTasks } from "./sources/todoist.ts"
import type { HabitSource, TaskSource } from "./sources/types.ts"

// Each service is a `.many()` slot, so one that is not linked is skipped instead of hiding the
// app. One copy of Personal OS belongs to one person; a slot with two accounts uses the first.
const requirements = {
  user: {
    accounts: {
      ticktick: ticktick.many(),
      todoist: todoist.many(),
      healthConnect: hcPhone.many(),
      appleHealth: iphone.many(),
    },
  },
}

type Query = QueryContext<typeof requirements>
type Mutation = MutationContext<typeof requirements>
type Context = Pick<Query, "user" | "fetch" | "signal">

const first = <T>(accounts: readonly T[] | undefined) => accounts?.[0]

/**
 * The value without keys whose value is undefined. Executor checks a result as JSON, where an
 * optional field must be absent rather than undefined, and refuses the whole call otherwise.
 */
const withoutUndefined = <T>(value: T): T => {
  if (Array.isArray(value)) return value.map(withoutUndefined) as T
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => (item === undefined ? [] : [[key, withoutUndefined(item)]])),
  ) as T
}

const linkedApps = (ctx: Pick<Query, "user">) => ({
  ticktick: (ctx.user?.accounts.ticktick.length ?? 0) > 0,
  todoist: (ctx.user?.accounts.todoist.length ?? 0) > 0,
})

/** The task app to use: the saved choice if it is still linked, else the only one linked. */
const taskAppOf = (ctx: Pick<Query, "user">, settings: Settings): TaskApp | undefined => {
  const linked = linkedApps(ctx)
  if (settings.taskApp && linked[settings.taskApp]) return settings.taskApp
  if (linked.ticktick !== linked.todoist) return linked.ticktick ? "ticktick" : "todoist"
  return undefined
}

/**
 * Open the task app (and TickTick's habits, when TickTick is linked) for one call. TickTick is
 * one MCP session for the whole call; Todoist is plain HTTPS.
 */
const withSources = async <T>(
  ctx: Context,
  app: TaskApp,
  timezone: string,
  habitsFallback: HabitSource,
  use: (tasks: TaskSource, habits: HabitSource) => Promise<T>,
): Promise<T> => {
  const tick = first(ctx.user?.accounts.ticktick)
  if (app === "ticktick") {
    if (!tick) throw new Error("Connect TickTick to Personal OS first.")
    return withMcp({ url: ticktickUrl, headers: oauthHeaders(tick), fetch: ctx.fetch, signal: ctx.signal, label: "TickTick" }, (call) =>
      use(ticktickTasks(call, timezone), ticktickHabits(call, timezone)),
    )
  }
  const account = first(ctx.user?.accounts.todoist)
  if (!account) throw new Error("Connect Todoist to Personal OS first.")
  const token = account.method === "oauth" ? account.fields.access_token : account.fields.token
  const tasks = todoistTasks({ token, fetch: ctx.fetch, signal: ctx.signal, timezone })
  // Todoist has no habits, so its users keep habits in Personal OS.
  return use(tasks, habitsFallback)
}

/** Settings that are complete enough to build a plan, or an error that says what is missing. */
const readyOrThrow = (ctx: Pick<Query, "user">, settings: Settings) => {
  const app = taskAppOf(ctx, settings)
  if (!app) throw new Error("Connect TickTick or Todoist to Personal OS, then choose your lists in Settings.")
  if (!settings.goalsList || settings.taskApp !== app) throw new Error("Choose your goals list in Settings first.")
  const lists: Lists = { goals: settings.goalsList.id, month: settings.monthList?.id, week: settings.weekList?.id }
  return { app, lists, timezone: timezoneOf(settings) }
}

// ---- Setup ----

/** What Settings shows: what is linked, what is chosen, and when each phone last sent data. */
const setupOf = (ctx: Pick<Query, "user" | "sql">) => {
  const settings = readSettings(ctx.sql)
  const app = taskAppOf(ctx, settings)
  const current = settings.taskApp === app
  const phone = (key: "healthConnect" | "appleHealth", source: "health_connect" | "apple_health") => ({
    linked: (ctx.user?.accounts[key].length ?? 0) > 0,
    ...lastSent(ctx.sql, source),
  })
  return withoutUndefined({
    ready: app !== undefined && current && settings.goalsList !== undefined,
    timezone: settings.timezone,
    linked: linkedApps(ctx),
    taskApp: app,
    lists: current ? { goals: settings.goalsList, month: settings.monthList, week: settings.weekList } : {},
    habitsFrom: app === "ticktick" ? "ticktick" : "app",
    phones: { healthConnect: phone("healthConnect", "health_connect"), appleHealth: phone("appleHealth", "apple_health") },
  })
}

export const setupGet = query(
  {
    description:
      "What Personal OS is connected to and how it is set up: which task app and lists it reads, the timezone, where habits come from, and when each phone last sent health data. `ready` is false until a task app and a goals list are chosen.",
    input: object({}),
    output: Setup,
  },
  async (ctx: Query) => setupOf(ctx),
)

export const setupLists = query(
  {
    description: "The lists (TickTick) or projects (Todoist) the user can choose from in Settings.",
    input: object({ taskApp: string({ description: "ticktick or todoist" }) }),
    output: array(List),
  },
  async (ctx: Query, input) => {
    if (input.taskApp !== "ticktick" && input.taskApp !== "todoist") throw new Error("taskApp is ticktick or todoist.")
    const settings = readSettings(ctx.sql)
    return withSources(ctx, input.taskApp, timezoneOf(settings), appHabits(ctx.sql), (tasks) => tasks.lists())
  },
)

export const setupSave = mutation(
  {
    description:
      "Save Settings: the timezone, the task app, and which of its lists hold goals (required), this month's tasks and this week's tasks (optional). Agents: only when the user asked in this conversation.",
    input: SaveSetup,
    output: Setup,
  },
  async (ctx: Mutation, input) => {
    if (!isTimezone(input.timezone)) throw new Error(`${input.timezone} is not a timezone, such as Europe/Berlin.`)
    if (input.taskApp !== "ticktick" && input.taskApp !== "todoist") throw new Error("taskApp is ticktick or todoist.")
    const taskApp: TaskApp = input.taskApp
    if (!linkedApps(ctx)[taskApp]) throw new Error(`Connect ${taskApp === "ticktick" ? "TickTick" : "Todoist"} first.`)
    const lists = await withSources(ctx, taskApp, input.timezone, appHabits(ctx.sql), (tasks) => tasks.lists())
    const pick = (id: string | undefined) => {
      if (id === undefined || id === "") return undefined
      const list = lists.find((item) => item.id === id)
      if (!list) throw new Error(`List ${id} is not one of your ${taskApp === "ticktick" ? "TickTick lists" : "Todoist projects"}.`)
      return { id: list.id, name: withoutEmoji(list.name) }
    }
    const goalsList = pick(input.goalsList)
    if (!goalsList) throw new Error("Choose a goals list.")
    writeSettings(ctx.sql, {
      timezone: input.timezone,
      taskApp,
      goalsList,
      monthList: pick(input.monthList ?? undefined),
      weekList: pick(input.weekList ?? undefined),
    })
    return setupOf(ctx)
  },
)

// ---- Dashboard ----

export const dashboardPlan = query(
  {
    description:
      "The week, the month and the year: goal steps due this week and this month, open tasks in the week and month lists, each habit's week, month, streak and 16 weeks of check-ins, and each goal's steps, progress, next step and on track / at risk / behind. Goals are the top-level tasks of the goals list; their subtasks are the steps. Change `refresh` to read the task app again.",
    input: object({ refresh: number({ description: "Any number; a new one reads the task app again" }).optional() }),
    output: Plan,
  },
  async (ctx: Query) => {
    const { app, lists, timezone } = readyOrThrow(ctx, readSettings(ctx.sql))
    const today = dayIn(timezone)
    return withoutUndefined(
      await withSources(ctx, app, timezone, appHabits(ctx.sql), (tasks, habits) => buildPlan(tasks, habits, lists, today)),
    )
  },
)

export const dashboardVitals = query(
  {
    description:
      "Workouts, runs, steps and sleep this week (from Monday) and this month, steps and sleep for each day this week, the latest weight, and when a phone last sent data.",
    input: object({}),
    output: Vitals,
  },
  async ({ sql }: Query) => withoutUndefined(buildVitals(sql, dayIn(timezoneOf(readSettings(sql))))),
)

export const dashboardHealth = query(
  {
    description:
      "Health for the Health page: per-day steps, sleep, distance and resting heart rate, per-week runs, run km and strength sessions, recent workouts, weights (phones and the hand log) and the run streak in weeks.",
    input: object({ days: number({ description: "How many days back, 28 to 400. Default 90." }).optional() }),
    output: Health,
  },
  async ({ sql }: Query, input) => {
    const today = dayIn(timezoneOf(readSettings(sql)))
    return withoutUndefined(buildHealth(sql, today, Math.min(Math.max(Math.round(input.days ?? 90), 28), 400)))
  },
)

const editableDay = (day: string | undefined, today: string) => {
  const chosen = day ?? today
  if (!isDay(chosen) || chosen > today || daysBetween(chosen, today) > HABIT_EDIT_DAYS)
    throw new Error(`A habit can be changed for today or the ${HABIT_EDIT_DAYS} days before it, not ${chosen}.`)
  return chosen
}

export const dashboardSetHabit = mutation(
  {
    description:
      "Tick or untick a habit for today or one of the 7 days before it. Agents: only when the user asked in this conversation.",
    input: object({
      habitId: string({ minLength: 1 }),
      day: string({ description: "YYYY-MM-DD. Defaults to today." }).optional(),
      done: boolean(),
    }),
    output: Done,
  },
  async (ctx: Mutation, input) => {
    const settings = readSettings(ctx.sql)
    const timezone = timezoneOf(settings)
    const day = editableDay(input.day ?? undefined, dayIn(timezone))
    const app = taskAppOf(ctx, settings)
    const local = appHabits(ctx.sql, ctx.sql)
    if (app !== "ticktick") await local.setDay(input.habitId, day, input.done)
    else await withSources(ctx, app, timezone, local, (_tasks, habits) => habits.setDay(input.habitId, day, input.done))
    return { ok: true }
  },
)

export const dashboardSetTaskDone = mutation(
  {
    description:
      "Complete or reopen a task in the goals, month or week list chosen in Settings; tasks in other lists are refused. Agents: only when the user asked in this conversation.",
    input: object({ taskId: string({ minLength: 1 }), done: boolean() }),
    output: Done,
  },
  async (ctx: Mutation, input) => {
    const settings = readSettings(ctx.sql)
    const { app, lists, timezone } = readyOrThrow(ctx, settings)
    const allowed = [lists.goals, lists.month, lists.week].filter((id) => id !== undefined)
    await withSources(ctx, app, timezone, appHabits(ctx.sql), async (tasks) => {
      const task = await tasks.task(input.taskId)
      if (!task) throw new Error("That task no longer exists.")
      if (!allowed.includes(task.listId)) throw new Error("Personal OS only changes tasks in the lists chosen in Settings.")
      await tasks.setDone(task, input.done)
    })
    return { ok: true }
  },
)

export const dashboardAddTask = mutation(
  {
    description:
      "Add a task to the week list (or the month list), undated or due on a day. The page's quick add calls this. Agents: only when the user asked in this conversation.",
    input: object({
      title: string({ minLength: 1 }),
      due: string({ description: "YYYY-MM-DD" }).optional(),
      to: string({ description: "week (default) or month" }).optional(),
    }),
    output: AddedTask,
  },
  async (ctx: Mutation, input) => {
    const settings = readSettings(ctx.sql)
    const { app, lists, timezone } = readyOrThrow(ctx, settings)
    const title = input.title.trim().slice(0, 200)
    if (title === "") throw new Error("The task needs a title.")
    const due = input.due ?? undefined
    if (due !== undefined && !isDay(due)) throw new Error("Due must be a day, YYYY-MM-DD.")
    const listId = input.to === "month" ? lists.month : lists.week
    if (listId === undefined) throw new Error(`Choose a ${input.to === "month" ? "month" : "week"} list in Settings first.`)
    const added = await withSources(ctx, app, timezone, appHabits(ctx.sql), (tasks) => tasks.add(listId, title, due))
    return withoutUndefined({ id: added.id, listId: added.listId, title: added.title, due: added.due })
  },
)

const bodyInput = object({
  day: string({ description: "YYYY-MM-DD. Defaults to today." }).optional(),
  weightKg: number({ description: "Morning weight in kg" }).optional(),
  sleepHours: number({ description: "Hours slept the night before" }).optional(),
  restingHr: number({ description: "Resting heart rate, beats per minute" }).optional(),
  note: string({ description: "Anything worth remembering, such as 'sore calves'" }).optional(),
})

export const dashboardLogBody = mutation(
  {
    description:
      "Log weight, sleep or resting heart rate by hand for today or a given day. Fields left out keep what that day already has.",
    input: bodyInput,
    output: Done,
  },
  async ({ sql }: Mutation, input) => {
    const today = dayIn(timezoneOf(readSettings(sql)))
    const day = input.day ?? today
    if (!isDay(day) || day > today || day < addDays(today, -365)) throw new Error("The day must be in the last year, YYYY-MM-DD.")
    saveBody(sql, {
      day,
      weightKg: input.weightKg ?? undefined,
      sleepHours: input.sleepHours ?? undefined,
      restingHr: input.restingHr ?? undefined,
      note: input.note ?? undefined,
    })
    return { ok: true }
  },
)

// ---- The app's own habits ----

export const habitsAdd = mutation(
  {
    description:
      "Add a habit Personal OS keeps itself (used when the task app is Todoist, which has no habits). Agents: only when the user asked in this conversation.",
    input: object({
      name: string({ minLength: 1 }),
      perWeek: number({ description: "Times a week, 1 to 7. Default 7 (daily)." }).optional(),
    }),
    output: AppHabit,
  },
  async ({ sql }: Mutation, input) => {
    const name = input.name.trim().slice(0, 80)
    if (name === "") throw new Error("The habit needs a name.")
    return addAppHabit(sql, name, Math.min(7, Math.max(1, Math.round(input.perWeek ?? 7))))
  },
)

export const habitsArchive = mutation(
  {
    description: "Stop showing one of the habits Personal OS keeps. Its history is kept. Agents: only when the user asked.",
    input: object({ habitId: string({ minLength: 1 }) }),
    output: Done,
  },
  async ({ sql }: Mutation, input) => {
    archiveAppHabit(sql, input.habitId)
    return { ok: true }
  },
)

// ---- Phones ----

const empty = object({})

/** Read a phone's JSON delivery after checking its secret. */
const delivery = async (request: Request, secret: string): Promise<Json | Response> => {
  const auth = request.headers.get("authorization") ?? ""
  if (!sameSecret(auth.replace(/^Bearer\s+/i, ""), secret)) return new Response("unauthorized", { status: 401 })
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return new Response("body is not JSON", { status: 400 })
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload))
    return new Response("body is not a JSON object", { status: 400 })
  return payload as Json
}

const phoneWebhook = (
  user: "healthConnect" | "appleHealth",
  instructions: string,
  ingest: (sql: WebhookContext<typeof requirements>["sql"], payload: Json, timezone: string) => Ingested,
) =>
  ({
    account: { user },
    config: empty,
    state: empty,
    // The phone sends the generated secret as a bearer token; neither app signs its requests.
    setup: { signingSecret: "executor", instructions },
    handle: async (ctx, { request, secret }) => {
      const payload = await delivery(request, secret)
      if (payload instanceof Response) return payload
      const stored = ingest(ctx.sql, payload, timezoneOf(readSettings(ctx.sql)))
      return Response.json({ ok: true, ...stored })
    },
  }) satisfies Webhook<WebhookContext<typeof requirements>, typeof empty, typeof empty>

const healthConnect = phoneWebhook(
  "healthConnect",
  "In HC Webhook on your Android phone, open Webhooks and add one: URL = the callback URL shown here, delivery format JSON. Add a custom header named Authorization with the value Bearer followed by a space and the signing secret shown here. Pick the data types to send (steps, sleep, exercise, distance, active calories, resting heart rate, weight), then tap Test.",
  ingestHealthConnect,
)

const appleHealth = phoneWebhook(
  "appleHealth",
  "In Health Auto Export on your iPhone, add a REST API automation: URL = the callback URL shown here, format JSON, Export Version 2. Add a header with key Authorization and value Bearer followed by a space and the signing secret shown here. Include Health Metrics (step count, walking + running distance, active energy, sleep analysis, resting heart rate, weight) and Workouts, then tap Run Now.",
  ingestAppleHealth,
)

// ---- App ----

const icon = `data:image/svg+xml;base64,${btoa(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#1d1d1f"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 8.5V12l2.5 1.5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
)}`

export default defineApp({ ...requirements, icons: [{ src: icon, mimeType: "image/svg+xml" }] }, async () => ({
  tools: router(
    {
      setup: router(
        { get: setupGet, lists: setupLists, save: setupSave },
        { title: "Setup", description: "How Personal OS is connected and which lists it reads." },
      ),
      dashboard: router(
        {
          plan: dashboardPlan,
          vitals: dashboardVitals,
          health: dashboardHealth,
          setHabit: dashboardSetHabit,
          setTaskDone: dashboardSetTaskDone,
          addTask: dashboardAddTask,
          logBody: dashboardLogBody,
        },
        {
          title: "Dashboard",
          description:
            "The week, month and year from the task app, habits, and health from the phone, plus the page's four actions: tick a habit, complete a task, add a task and log body measurements.",
        },
      ),
      habits: router(
        { add: habitsAdd, archive: habitsArchive },
        { title: "Habits", description: "Habits Personal OS keeps itself, for task apps without habits." },
      ),
    },
    {
      title: "Personal OS",
      description:
        "One person's week, month and year: goals and steps from TickTick or Todoist, habits with streaks, and health from Health Connect or Apple Health.",
    },
  ),
  webhooks: { healthConnect, appleHealth },
}))
