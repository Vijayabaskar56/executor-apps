// Writes the invented demo the fixture preview serves (`npx vite --mode fixtures`) and the
// listing screenshots show. Everyone in it is made up. The plan comes from the server's own
// buildPlan over fake task and habit sources, so its shape and counts match the live page.
//
//   node demo/generate.ts            (from life-os/web)
//
// Folders: the default demo at the root, `first-run/` (nothing set up yet) and `new/` (just set
// up: goals without steps, no habits, no phone). Pick one with `?demo=first-run`.

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { addDays, daysBetween, mondayOf, monthStartOf } from "../../dates.ts"
import { streaks } from "../../habit-counts.ts"
import { buildPlan } from "../../plan.ts"
import type { Health, HealthDay, HealthWeek, List, Period, Plan, Session, Setup, Vitals } from "../../schema.ts"
import type { HabitSource, SourceHabit, SourceTask, TaskSource } from "../../sources/types.ts"

const TODAY = "2026-12-11"
const TIMEZONE = "Europe/Berlin"
/** When the phone last sent data: early this morning. */
const LAST_SENT = `${TODAY}T06:42:00Z`
const HEALTH_DAYS = 365
/** The phone started sending in spring, and was left at home for three summer weeks. */
const PHONE_FROM = "2026-03-09"
const GAP = { from: "2026-08-03", to: "2026-08-23" }

const here = dirname(fileURLToPath(import.meta.url))

// ---- A seeded random, so the demo is the same every time it is generated ----

let seed = 20261211
function random() {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const between = (low: number, high: number) => low + random() * (high - low)
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places
const weekdayOf = (day: string) => (new Date(Date.parse(day)).getUTCDay() + 6) % 7

// ---- Lists ----

const todoistLists: List[] = [
  { id: "inbox", name: "Inbox" },
  { id: "goals", name: "Goals" },
  { id: "month", name: "This month" },
  { id: "week", name: "This week" },
  { id: "work", name: "Work" },
  { id: "home", name: "Home" },
  { id: "groceries", name: "Groceries" },
]

const ticktickLists: List[] = [
  { id: "tt-inbox", name: "Inbox" },
  { id: "tt-goals", name: "Goals" },
  { id: "tt-month", name: "Monthly" },
  { id: "tt-week", name: "Weekly" },
  { id: "tt-reading", name: "Reading list" },
]

// ---- Tasks: four goals with steps, a week list and a month list ----

const task = (id: string, listId: string, title: string, extra: Partial<SourceTask> = {}): SourceTask => ({
  id,
  listId,
  title,
  done: false,
  recurring: false,
  ...extra,
})

const goalTasks: SourceTask[] = [
  task("g-half", "goals", "Run a half marathon", { due: "2027-04-25" }),
  task("s-half-1", "goals", "Run 10 km without stopping", { parentId: "g-half", due: "2026-10-04", done: true }),
  task("s-half-2", "goals", "Sign up for the spring half", { parentId: "g-half", due: "2026-11-01", done: true }),
  task("s-half-3", "goals", "Long run of 14 km", { parentId: "g-half", due: "2026-12-13" }),
  task("s-half-4", "goals", "Long run of 16 km", { parentId: "g-half", due: "2026-12-27" }),
  task("s-half-5", "goals", "Long run of 18 km", { parentId: "g-half", due: "2027-02-21" }),
  task("s-half-6", "goals", "Taper and race day", { parentId: "g-half", due: "2027-04-25" }),

  task("g-books", "goals", "Read 24 books", { due: "2026-12-31" }),
  task("s-book-1", "goals", "Read 6 books by March", { parentId: "g-books", due: "2026-03-31", done: true }),
  task("s-book-2", "goals", "Read 12 books by June", { parentId: "g-books", due: "2026-06-30", done: true }),
  task("s-book-3", "goals", "Read 18 books by September", { parentId: "g-books", due: "2026-09-30", done: true }),
  task("s-book-4", "goals", "Finish Piranesi, book 21", { parentId: "g-books", due: "2026-12-14" }),
  task("s-book-5", "goals", "Finish The Overstory, book 22", { parentId: "g-books", due: "2026-12-22" }),
  task("s-book-6", "goals", "Read the last two short ones", { parentId: "g-books", due: "2026-12-31" }),

  task("g-ship", "goals", "Ship a side project", { due: "2027-03-31" }),
  task("s-ship-1", "goals", "Sketch the first screens", { parentId: "g-ship", due: "2026-10-18", done: true }),
  task("s-ship-2", "goals", "Build the sign-up flow", { parentId: "g-ship", due: "2026-11-22", done: true }),
  task("s-ship-3", "goals", "Put up a landing page", { parentId: "g-ship", due: "2026-12-09" }),
  task("s-ship-4", "goals", "Invite ten beta testers", { parentId: "g-ship", due: "2026-12-19" }),
  task("s-ship-5", "goals", "Fix what the testers find", { parentId: "g-ship", due: "2027-02-14" }),
  task("s-ship-6", "goals", "Launch it", { parentId: "g-ship", due: "2027-03-26" }),

  task("g-spanish", "goals", "Hold a conversation in Spanish", { due: "2027-06-30" }),
  task("s-es-1", "goals", "Finish the A1 course", { parentId: "g-spanish", due: "2026-11-15", done: true }),
  task("s-es-2", "goals", "Book a weekly tutor", { parentId: "g-spanish", due: "2026-12-16" }),
  task("s-es-3", "goals", "Talk for 15 minutes with the tutor", { parentId: "g-spanish", due: "2027-02-28" }),
  task("s-es-4", "goals", "Watch a film without subtitles", { parentId: "g-spanish" }),
]

const weekTasks: SourceTask[] = [
  task("w-1", "week", "Renew passport photos", { due: "2026-12-12" }),
  task("w-2", "week", "Call the landlord about the heater"),
  task("w-3", "week", "Plan the Christmas dinner menu", { due: "2026-12-13" }),
  task("w-4", "week", "Return library books"),
  task("w-5", "week", "Water the plants", { recurring: true }),
]

const monthTasks: SourceTask[] = [
  task("m-1", "month", "Book train tickets home", { due: "2026-12-18" }),
  task("m-2", "month", "Buy gifts for the family", { due: "2026-12-20" }),
  task("m-3", "month", "Write the year-end review", { due: "2026-12-30" }),
]

const taskSource = (tasks: SourceTask[]): TaskSource => ({
  kind: "todoist",
  lists: async () => todoistLists,
  tasks: async (listId) => tasks.filter((item) => item.listId === listId),
  task: async (taskId) => tasks.find((item) => item.id === taskId),
  setDone: async () => {},
  add: async (listId, title, due) => task(`new-${title}`, listId, title, due === undefined ? {} : { due }),
})

// ---- Habits: how likely each is done on a day, by weekday ----

interface DemoHabit {
  id: string
  name: string
  perWeek: number
  /** Chance it was done on each weekday, Monday first. */
  odds: readonly number[]
  /** This week so far, Monday first and today last, set by hand so Home reads well. */
  thisWeek: readonly boolean[]
}

const demoHabits: DemoHabit[] = [
  { id: "h-meditate", name: "Meditate", perWeek: 7, odds: [0.95, 0.95, 0.92, 0.95, 0.9, 0.85, 0.88], thisWeek: [true, true, true, true, true] },
  { id: "h-stretch", name: "Stretch", perWeek: 5, odds: [0.8, 0.75, 0.7, 0.8, 0.6, 0.55, 0.65], thisWeek: [true, true, false, true, false] },
  { id: "h-read", name: "Read 20 pages", perWeek: 7, odds: [0.9, 0.85, 0.9, 0.88, 0.75, 0.95, 0.95], thisWeek: [true, true, true, true, false] },
  { id: "h-gym", name: "Gym", perWeek: 3, odds: [0.85, 0.1, 0.6, 0.15, 0.8, 0.2, 0.05], thisWeek: [true, false, true, false, false] },
]

const habitSource = (habits: DemoHabit[]): HabitSource => ({
  kind: "app",
  habits: async (from, to): Promise<SourceHabit[]> =>
    habits.map((habit) => {
      const doneDays = new Set<string>()
      const weekStart = mondayOf(to)
      for (let day = from; day < weekStart; day = addDays(day, 1)) if (random() < (habit.odds[weekdayOf(day)] ?? 0)) doneDays.add(day)
      habit.thisWeek.forEach((done, index) => {
        if (done) doneDays.add(addDays(weekStart, index))
      })
      return { id: habit.id, name: habit.name, perWeek: habit.perWeek, doneDays }
    }),
  setDay: async () => {},
})

// ---- Health: daily totals, workouts and weights ----

interface Workout {
  id: string
  day: string
  type: string
  name: string
  minutes: number
  km?: number
  avgHr: number
}

interface DayTotals {
  day: string
  steps: number
  sleep: number
  km: number
  kcal: number
  restingHr: number
}

const inGap = (day: string) => day >= GAP.from && day <= GAP.to
const sentOn = (day: string) => day >= PHONE_FROM && day <= TODAY && !inGap(day)

/** Training builds through the year: longer runs as the half marathon nears. */
const fitness = (day: string) => Math.min(1, Math.max(0, daysBetween(PHONE_FROM, day) / 270))

function workoutsOn(day: string): Workout[] {
  const weekday = weekdayOf(day)
  const level = fitness(day)
  const workouts: Workout[] = []
  const run = (name: string, km: number) => {
    const pace = between(5.6, 6.3) - level * 0.4
    workouts.push({ id: `run-${day}`, day, type: "running", name, km: round(km, 2), minutes: Math.round(km * pace), avgHr: Math.round(between(146, 162)) })
  }
  if (weekday === 1 && random() < 0.85) run("Outdoor Run", between(4.5, 6.5) + level * 2)
  if (weekday === 3 && random() < 0.7) run("Tempo Run", between(5, 7) + level * 1.5)
  if (weekday === 6 && random() < 0.9) run("Long Run", between(7, 9) + level * 5)
  if ((weekday === 0 || weekday === 4) && random() < 0.8)
    workouts.push({ id: `gym-${day}`, day, type: "strength", name: "Strength Training", minutes: Math.round(between(40, 60)), avgHr: Math.round(between(112, 128)) })
  if (weekday === 2 && random() < 0.35) workouts.push({ id: `yoga-${day}`, day, type: "yoga", name: "Yoga", minutes: 30, avgHr: 92 })
  if (weekday === 5 && random() < 0.2)
    workouts.push({ id: `ride-${day}`, day, type: "cycling", name: "Outdoor Cycle", minutes: Math.round(between(50, 80)), km: round(between(18, 32), 2), avgHr: 128 })
  return workouts
}

function totalsOn(day: string, workouts: Workout[]): DayTotals {
  const weekend = weekdayOf(day) >= 5
  const ranKm = workouts.reduce((sum, workout) => sum + (workout.type === "running" ? (workout.km ?? 0) : 0), 0)
  // Today is only half over, so its steps are a morning's worth.
  const partial = day === TODAY ? 0.38 : 1
  const steps = Math.round((between(6200, 10400) + (weekend ? 1800 : 0) + ranKm * 650) * partial)
  return {
    day,
    steps,
    sleep: round(between(6.3, 8.1) + (weekend ? 0.4 : 0), 1),
    km: round(steps * 0.00075, 2),
    kcal: Math.round(steps * 0.045 + ranKm * 62),
    restingHr: Math.round(60 - fitness(day) * 6 + between(-1.5, 1.5)),
  }
}

const healthFrom = mondayOf(addDays(TODAY, -(HEALTH_DAYS - 1)))
const allDays: string[] = []
for (let day = healthFrom; day <= TODAY; day = addDays(day, 1)) allDays.push(day)

const workoutsByDay = new Map(allDays.map((day) => [day, sentOn(day) ? workoutsOn(day) : []]))
// Today's workout is still to come, so only the morning's data is in.
workoutsByDay.set(TODAY, [])
const totals = allDays.filter(sentOn).map((day) => totalsOn(day, workoutsByDay.get(day) ?? []))
const workouts = allDays.flatMap((day) => workoutsByDay.get(day) ?? []).sort((a, b) => b.day.localeCompare(a.day))

/** A scale reading most Saturday mornings, drifting down as training builds. */
const weights = allDays
  .filter((day) => sentOn(day) && weekdayOf(day) === 5)
  .map((day) => ({ day, kg: round(78.6 - fitness(day) * 3.4 + between(-0.4, 0.4), 1) }))

const average = (values: number[]) => (values.length === 0 ? undefined : values.reduce((sum, value) => sum + value, 0) / values.length)

const periodOf = (days: DayTotals[], sessions: Workout[]): Period => {
  const runs = sessions.filter((workout) => workout.type === "running")
  const stepsAvg = average(days.map((day) => day.steps))
  const sleepAvg = average(days.map((day) => day.sleep))
  return {
    runs: runs.length,
    runKm: round(runs.reduce((sum, workout) => sum + (workout.km ?? 0), 0), 2),
    strengthSessions: sessions.filter((workout) => workout.type === "strength").length,
    workouts: sessions.filter((workout) => workout.type !== "walking").length,
    ...(stepsAvg === undefined ? {} : { stepsAvg: Math.round(stepsAvg) }),
    ...(sleepAvg === undefined ? {} : { sleepAvg: round(sleepAvg, 1) }),
  }
}

function buildHealth(): Health {
  const weeks: HealthWeek[] = []
  for (let weekStart = healthFrom; weekStart <= TODAY; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 6)
    const inWeek = (row: { day: string }) => row.day >= weekStart && row.day <= weekEnd
    const period = periodOf(totals.filter(inWeek), workouts.filter(inWeek))
    weeks.push({ weekStart, runs: period.runs, runKm: period.runKm, strengthSessions: period.strengthSessions, stepsAvg: period.stepsAvg, sleepAvg: period.sleepAvg })
  }
  const days: HealthDay[] = totals.map((day) => ({
    day: day.day,
    steps: day.steps,
    // Last night's sleep counts on the morning it ended, which today already has.
    sleepHours: day.sleep,
    distanceKm: day.km,
    activeKcal: day.kcal,
    restingHr: day.restingHr,
  }))
  const sessions: Session[] = workouts.slice(0, 30).map((workout) => ({
    id: workout.id,
    day: workout.day,
    type: workout.type,
    name: workout.name,
    minutes: workout.minutes,
    ...(workout.km === undefined ? {} : { km: workout.km, paceMinPerKm: round(workout.minutes / workout.km, 2) }),
    avgHr: workout.avgHr,
    source: "apple_health",
  }))
  return {
    today: TODAY,
    from: healthFrom,
    days,
    weeks,
    sessions,
    weights,
    runStreakWeeks: streaks(weeks.map((week) => week.runs > 0)).current,
    lastSent: LAST_SENT,
  }
}

function buildVitals(): Vitals {
  const weekStart = mondayOf(TODAY)
  const monthStart = monthStartOf(TODAY)
  const since = <Row extends { day: string }>(rows: Row[], start: string) => rows.filter((row) => row.day >= start)
  const thisWeek = since(totals, weekStart)
  const latest = weights.at(-1)
  return {
    today: TODAY,
    week: periodOf(thisWeek, since(workouts, weekStart)),
    month: periodOf(since(totals, monthStart), since(workouts, monthStart)),
    stepsByDay: thisWeek.map((day) => ({ day: day.day, steps: day.steps })),
    sleepByDay: thisWeek.map((day) => ({ day: day.day, hours: day.sleep })),
    ...(latest === undefined ? {} : { weightKg: latest.kg, weightDay: latest.day }),
    lastSent: LAST_SENT,
  }
}

const emptyPeriod: Period = { runs: 0, runKm: 0, strengthSessions: 0, workouts: 0 }

const emptyVitals: Vitals = { today: TODAY, week: emptyPeriod, month: emptyPeriod, stepsByDay: [], sleepByDay: [] }

function emptyHealth(): Health {
  const weeks: HealthWeek[] = []
  for (let weekStart = healthFrom; weekStart <= TODAY; weekStart = addDays(weekStart, 7)) weeks.push({ weekStart, runs: 0, runKm: 0, strengthSessions: 0 })
  return { today: TODAY, from: healthFrom, days: [], weeks, sessions: [], weights: [], runStreakWeeks: 0 }
}

// ---- Setup ----

const noPhone = { linked: false }

const readySetup: Setup = {
  ready: true,
  timezone: TIMEZONE,
  linked: { ticktick: false, todoist: true },
  taskApp: "todoist",
  lists: { goals: { id: "goals", name: "Goals" }, month: { id: "month", name: "This month" }, week: { id: "week", name: "This week" } },
  habitsFrom: "app",
  phones: { healthConnect: noPhone, appleHealth: { linked: true, lastSent: LAST_SENT, lastTest: "2026-03-09T18:20:00Z" } },
}

const firstRunSetup: Setup = {
  ready: false,
  linked: { ticktick: true, todoist: true },
  lists: {},
  habitsFrom: "app",
  phones: { healthConnect: noPhone, appleHealth: noPhone },
}

const newSetup: Setup = {
  ...readySetup,
  lists: { goals: { id: "goals", name: "Goals" } },
  phones: { healthConnect: noPhone, appleHealth: noPhone },
}

// ---- Write ----

/** JSON has no undefined; Executor's answers leave such keys out, and so does the demo. */
function withoutUndefined<Value>(value: Value): Value {
  return JSON.parse(JSON.stringify(value)) as Value
}

function write(folder: string, files: Record<string, unknown>) {
  const target = join(here, folder)
  mkdirSync(target, { recursive: true })
  for (const [name, content] of Object.entries(files)) writeFileSync(join(target, `${name}.json`), `${JSON.stringify(content, null, 2)}\n`)
}

const lists = { "lists-todoist": todoistLists, "lists-ticktick": ticktickLists }
const fullLists = { goals: "goals", month: "month", week: "week" }

const plan: Plan = await buildPlan(taskSource([...goalTasks, ...weekTasks, ...monthTasks]), habitSource(demoHabits), fullLists, TODAY)
write(".", { setup: readySetup, plan: withoutUndefined(plan), vitals: buildVitals(), health: withoutUndefined(buildHealth()), ...lists })

write("first-run", { setup: firstRunSetup, vitals: emptyVitals, health: emptyHealth(), ...lists })

const bareGoals = goalTasks.filter((item) => item.parentId === undefined)
const newPlan: Plan = await buildPlan(taskSource(bareGoals), habitSource([]), { goals: "goals" }, TODAY)
write("new", { setup: newSetup, plan: withoutUndefined(newPlan), vitals: emptyVitals, health: emptyHealth(), ...lists })
