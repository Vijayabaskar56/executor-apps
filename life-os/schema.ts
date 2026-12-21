/** Shapes the page and agents read; safe to import from browser and server code. */
import { array, boolean, number, object, string, type Infer } from "apps"

const day = (description: string) => string({ description: `${description}, YYYY-MM-DD in the user's timezone` })

// ---- Setup ----

export const List = object({ id: string(), name: string() })
export type List = Infer<typeof List>

const Phone = object({
  linked: boolean({ description: "A phone account is linked to this app" }),
  lastSent: string({ description: "When it last sent data, ISO-8601" }).optional(),
  lastTest: string({ description: "When its Test button last reached the app, ISO-8601" }).optional(),
})

export const Setup = object({
  /** True once a task app and a goals list are chosen; the page shows Settings until then. */
  ready: boolean(),
  timezone: string({ description: "IANA timezone the app counts days in, such as Europe/Berlin" }).optional(),
  /** Task apps with a linked account. Exactly one is used; if both are linked, `taskApp` picks. */
  linked: object({ ticktick: boolean(), todoist: boolean() }),
  taskApp: string({ description: "ticktick or todoist" }).optional(),
  lists: object({
    goals: List.optional(),
    month: List.optional(),
    week: List.optional(),
  }),
  habitsFrom: string({ description: "ticktick (TickTick's own habits) or app (habits kept by Personal OS)" }),
  phones: object({ healthConnect: Phone, appleHealth: Phone }),
})
export type Setup = Infer<typeof Setup>

export const SaveSetup = object({
  timezone: string({ minLength: 1, description: "IANA timezone, such as Europe/Berlin" }),
  taskApp: string({ description: "ticktick or todoist" }),
  goalsList: string({ minLength: 1, description: "Id of the list whose top-level tasks are goals" }),
  monthList: string({ description: "Id of a list for this month's tasks" }).optional(),
  weekList: string({ description: "Id of a list for this week's tasks; quick add puts tasks here" }).optional(),
})
export type SaveSetup = Infer<typeof SaveSetup>

// ---- Plan: week, month and year ----

/** An open goal step, with the goal it belongs to. */
const Step = object({
  id: string(),
  listId: string(),
  title: string(),
  due: day("Due day").optional(),
  goalId: string(),
  goalTitle: string(),
  overdue: boolean(),
})

/** A task from the week or month list. */
const Task = object({ id: string(), listId: string(), title: string(), due: day("Due day").optional() })

const Habit = object({
  id: string(),
  name: string(),
  /** Done or not on each day, Monday to Sunday. */
  week: array(boolean()),
  weekDone: number(),
  weekTarget: number({ description: "Times a week the habit asks for (7 for daily)" }),
  monthDone: number(),
  monthSoFar: number({ description: "What the target asks for by today" }),
  monthTarget: number({ description: "Target for the whole month" }),
  doneToday: boolean(),
  streak: number({ description: "Current run: days in a row for a daily habit, weeks that met the target otherwise" }),
  bestStreak: number({ description: "Longest run inside `history`" }),
  streakUnit: string({ description: "days or weeks" }),
  historyStart: day("The Monday `history` starts on"),
  /** Done or not on each day from `historyStart` to today. */
  history: array(boolean()),
})

const GoalStep = object({ id: string(), listId: string(), title: string(), due: day("Due day").optional(), done: boolean() })

const Goal = object({
  id: string(),
  listId: string(),
  title: string({ description: "Without a leading emoji" }),
  due: day("The goal's own due day").optional(),
  daysLeft: number({ description: "Days until `due`; negative once it has passed" }).optional(),
  stepsDone: number(),
  stepsTotal: number(),
  /** The goal's subtasks, open and done, by due day (undated last). */
  steps: array(GoalStep),
  nextStep: string().optional(),
  nextStepDue: day("Due day of the next step").optional(),
  status: string({ description: "on track, at risk or behind, worked out from due days and progress" }),
})

export const Plan = object({
  today: day("Today"),
  weekStart: day("Monday of this week"),
  weekEnd: day("Sunday of this week"),
  month: string({ description: "Month name, such as December" }),
  taskApp: string({ description: "ticktick or todoist" }),
  /** Open goal steps due by Sunday, overdue ones included, soonest first. */
  weekSteps: array(Step),
  /** Open tasks in the week list due by Sunday or undated. Empty when no week list is chosen. */
  weekTasks: array(Task),
  /** Open goal steps due after this week and by the end of the month. */
  monthSteps: array(Step),
  /** Open tasks in the month list. Empty when no month list is chosen. */
  monthTasks: array(Task),
  habitsFrom: string({ description: "ticktick or app" }),
  habits: array(Habit),
  goals: array(Goal),
})
export type Plan = Infer<typeof Plan>
export type Goal = Infer<typeof Goal>
export type GoalStep = Infer<typeof GoalStep>
export type Step = Infer<typeof Step>
export type Task = Infer<typeof Task>
export type Habit = Infer<typeof Habit>

// ---- Health ----

const Period = object({
  runs: number(),
  runKm: number(),
  strengthSessions: number(),
  workouts: number({ description: "All sessions except walks" }),
  stepsAvg: number().optional(),
  sleepAvg: number({ description: "Hours" }).optional(),
})

/** This week and month at a glance, for Home. */
export const Vitals = object({
  today: day("Today"),
  week: Period,
  month: Period,
  /** Steps on each day Monday to Sunday; missing days are absent from `stepsByDay`. */
  stepsByDay: array(object({ day: string(), steps: number() })),
  sleepByDay: array(object({ day: string(), hours: number() })),
  weightKg: number().optional(),
  weightDay: string().optional(),
  lastSent: string({ description: "When any phone last sent data, ISO-8601" }).optional(),
})
export type Vitals = Infer<typeof Vitals>
export type Period = Infer<typeof Period>

const HealthDay = object({
  day: string(),
  steps: number().optional(),
  sleepHours: number().optional(),
  distanceKm: number().optional(),
  activeKcal: number().optional(),
  restingHr: number().optional(),
})

const HealthWeek = object({
  weekStart: string(),
  runs: number(),
  runKm: number(),
  strengthSessions: number(),
  stepsAvg: number().optional(),
  sleepAvg: number().optional(),
})

const Session = object({
  id: string(),
  day: string(),
  type: string({ description: "running, strength, walking, cycling, swimming, yoga, hiking, hiit or other" }),
  name: string({ description: "What the phone called it, such as Outdoor Run" }).optional(),
  minutes: number(),
  km: number().optional(),
  paceMinPerKm: number().optional(),
  avgHr: number().optional(),
  source: string({ description: "health_connect or apple_health" }),
})

export const Health = object({
  today: day("Today"),
  from: day("First day of the range"),
  /** Only days that have data, oldest first. */
  days: array(HealthDay),
  /** Every week in the range, oldest first, including weeks with nothing. */
  weeks: array(HealthWeek),
  /** Workouts (no walks), newest first, at most 30. */
  sessions: array(Session),
  /** Weights from phones and the hand log, oldest first. */
  weights: array(object({ day: string(), kg: number() })),
  runStreakWeeks: number({ description: "Weeks in a row with a run, up to this week" }),
  lastSent: string().optional(),
})
export type Health = Infer<typeof Health>
export type HealthDay = Infer<typeof HealthDay>
export type HealthWeek = Infer<typeof HealthWeek>
export type Session = Infer<typeof Session>

// ---- Actions ----

export const Done = object({ ok: boolean() })
export const AddedTask = Task
export const AppHabit = object({ id: string(), name: string(), perWeek: number() })
