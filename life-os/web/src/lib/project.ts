// What the plan looks like right after a tap, before the task app has answered. The live backend
// replays these over fresh data until the server's own read arrives; the fixture backend uses
// them as its only "server". All of them are pure and never change the plan they are given.

import { addDays, mondayOf, monthEndOf, monthStartOf } from "../../../dates.ts"
import { HABIT_HISTORY_WEEKS, habitCounts } from "../../../habit-counts.ts"
import type { Habit, Plan, Step, Task } from "../../../schema.ts"
import { daysBetween } from "./format.ts"

export interface HabitChange {
  habitId: string
  /** Defaults to today. */
  day?: string
  done: boolean
}

export interface TaskChange {
  taskId: string
  done: boolean
}

export interface NewTask {
  title: string
  due?: string
}

export interface NewHabit {
  name: string
  perWeek?: number
}

/** A daily habit, when no number of times a week is given. */
export const DAILY = 7

/** Where a completed step or task sat, so Undo can put it back before the server does. */
export type Removed =
  | { list: "weekSteps" | "monthSteps"; index: number; item: Step }
  | { list: "weekTasks" | "monthTasks"; index: number; item: Task }

/** A task or habit the user just added shows under this id until the server returns the real one. */
export const pendingId = (title: string) => `pending:${title}`

export const isPending = (id: string) => id.startsWith("pending:")

const dayOfMonth = (plan: Plan) => Number(plan.today.slice(8, 10))

export function withHabit(plan: Plan, change: HabitChange): Plan {
  return {
    ...plan,
    habits: plan.habits.map((habit) => {
      if (habit.id !== change.habitId) return habit
      const index = daysBetween(habit.historyStart, change.day ?? plan.today)
      if (index < 0 || index >= habit.history.length) return habit
      const history = habit.history.map((done, day) => (day === index ? change.done : done))
      return { ...habit, history, ...habitCounts(history, habit.weekTarget, dayOfMonth(plan)) }
    }),
  }
}

/** The open lists a task can leave when it is completed. */
export function findRemovable(plan: Plan, taskId: string): Removed | undefined {
  for (const list of ["weekSteps", "monthSteps"] as const) {
    const index = plan[list].findIndex((step) => step.id === taskId)
    const item = plan[list][index]
    if (item) return { list, index, item }
  }
  for (const list of ["weekTasks", "monthTasks"] as const) {
    const index = plan[list].findIndex((task) => task.id === taskId)
    const item = plan[list][index]
    if (item) return { list, index, item }
  }
  return undefined
}

const insertAt = <Item>(items: readonly Item[], index: number, item: Item) => [...items.slice(0, index), item, ...items.slice(index)]

/** `restore` is where the task sat before it was completed; without it a reopened task returns with the server's read. */
export function withTaskDone(plan: Plan, change: TaskChange, restore?: Removed): Plan {
  const goals = plan.goals.map((goal) => {
    if (!goal.steps.some((step) => step.id === change.taskId)) return goal
    const steps = goal.steps.map((step) => (step.id === change.taskId ? { ...step, done: change.done } : step))
    const next = steps.find((step) => !step.done)
    return {
      ...goal,
      steps,
      stepsDone: steps.filter((step) => step.done).length,
      nextStep: next?.title,
      nextStepDue: next?.due,
    }
  })

  if (change.done) {
    const open = <Item extends { id: string }>(items: readonly Item[]) => items.filter((item) => item.id !== change.taskId)
    return {
      ...plan,
      goals,
      weekSteps: open(plan.weekSteps),
      monthSteps: open(plan.monthSteps),
      weekTasks: open(plan.weekTasks),
      monthTasks: open(plan.monthTasks),
    }
  }

  if (!restore || findRemovable(plan, change.taskId)) return { ...plan, goals }
  // Two branches with the same body, so TypeScript narrows each list to its own item type.
  if (restore.list === "weekTasks" || restore.list === "monthTasks") {
    return { ...plan, goals, [restore.list]: insertAt(plan[restore.list], restore.index, restore.item) }
  }
  return { ...plan, goals, [restore.list]: insertAt(plan[restore.list], restore.index, restore.item) }
}

/** A task added from quick add, which always goes to the week list. */
export function withNewTask(plan: Plan, task: NewTask): Plan {
  const id = pendingId(task.title)
  if (plan.weekTasks.some((existing) => existing.id === id)) return plan
  // The plan's week list only carries tasks without a date or due by Sunday.
  if (task.due !== undefined && task.due > plan.weekEnd) return plan
  const added: Task = task.due === undefined ? { id, listId: "", title: task.title } : { id, listId: "", title: task.title, due: task.due }
  return { ...plan, weekTasks: [...plan.weekTasks, added] }
}

/** A new habit with nothing done yet, counted the way the server's plan counts one. */
export function withNewHabit(plan: Plan, habit: NewHabit): Plan {
  const id = pendingId(habit.name)
  if (plan.habits.some((existing) => existing.id === id)) return plan
  const perWeek = habit.perWeek ?? DAILY
  const historyStart = addDays(mondayOf(plan.today), -7 * (HABIT_HISTORY_WEEKS - 1))
  const history = Array.from({ length: daysBetween(historyStart, plan.today) + 1 }, () => false)
  const daysInMonth = daysBetween(monthStartOf(plan.today), monthEndOf(plan.today)) + 1
  const added: Habit = {
    id,
    name: habit.name,
    ...habitCounts(history, perWeek, dayOfMonth(plan)),
    weekTarget: perWeek,
    monthSoFar: Math.round((perWeek * dayOfMonth(plan)) / 7),
    monthTarget: Math.round((perWeek * daysInMonth) / 7),
    historyStart,
    history,
  }
  return { ...plan, habits: [...plan.habits, added] }
}

export function withoutHabit(plan: Plan, habitId: string): Plan {
  return { ...plan, habits: plan.habits.filter((habit) => habit.id !== habitId) }
}
