// The week, the month and the year's goals, from whichever task app is set up.
import { addDays, daysBetween, mondayOf, monthEndOf, monthName, monthStartOf } from "./dates.ts"
import { HABIT_HISTORY_WEEKS, habitCounts } from "./habit-counts.ts"
import type { Goal, Habit, Plan, Step, Task } from "./schema.ts"
import type { HabitSource, SourceTask, TaskSource } from "./sources/types.ts"

export type Lists = { goals: string; month?: string; week?: string }

/** A step this many days past due makes its goal behind rather than at risk. */
const BEHIND_AFTER_DAYS = 7
/** A goal this close with under half its steps done is at risk. */
const AT_RISK_WITHIN_DAYS = 14

/** A title without leading emoji; the page shows icons instead. */
export const withoutEmoji = (title: string) => title.replace(/^(\p{Extended_Pictographic}️?\s*)+/u, "").trim() || title

/**
 * On track, at risk or behind, from due days and progress alone.
 * Behind: the goal is past due, or an open step is over a week late.
 * At risk: a step is late, or the goal is two weeks away with under half its steps done.
 */
export const goalStatus = (daysLeft: number | undefined, latestStepDaysLate: number, stepsDone: number, stepsTotal: number) => {
  if ((daysLeft !== undefined && daysLeft < 0) || latestStepDaysLate > BEHIND_AFTER_DAYS) return "behind"
  const closeWithLittleDone = daysLeft !== undefined && daysLeft <= AT_RISK_WITHIN_DAYS && stepsDone * 2 < stepsTotal
  if (latestStepDaysLate > 0 || closeWithLittleDone) return "at risk"
  return "on track"
}

const byDue = <T extends { due?: string }>(a: T, b: T) => (a.due ?? "9999").localeCompare(b.due ?? "9999")

/** Habits with their week, month, streak and 16 weeks of history. */
export const buildHabits = async (source: HabitSource, today: string): Promise<Habit[]> => {
  const weekStart = mondayOf(today)
  const monthStart = monthStartOf(today)
  const historyStart = addDays(weekStart, -7 * (HABIT_HISTORY_WEEKS - 1))
  const habits = await source.habits(historyStart, today)
  const historyDays = daysBetween(historyStart, today) + 1
  const dayOfMonth = daysBetween(monthStart, today) + 1
  const daysInMonth = daysBetween(monthStart, monthEndOf(today)) + 1
  return habits.map((habit) => {
    const history = Array.from({ length: historyDays }, (_, index) => habit.doneDays.has(addDays(historyStart, index)))
    return {
      id: habit.id,
      name: habit.name,
      ...habitCounts(history, habit.perWeek, dayOfMonth),
      weekTarget: habit.perWeek,
      monthSoFar: Math.round((habit.perWeek * dayOfMonth) / 7),
      monthTarget: Math.round((habit.perWeek * daysInMonth) / 7),
      historyStart,
      history,
    }
  })
}

export const buildPlan = async (tasks: TaskSource, habitSource: HabitSource, lists: Lists, today: string): Promise<Plan> => {
  const weekStart = mondayOf(today)
  const weekEnd = addDays(weekStart, 6)
  const monthEnd = monthEndOf(today)
  const [goalTasks, monthList, weekList, habits] = await Promise.all([
    tasks.tasks(lists.goals),
    lists.month && lists.month !== lists.goals ? tasks.tasks(lists.month) : Promise.resolve([]),
    lists.week && lists.week !== lists.goals ? tasks.tasks(lists.week) : Promise.resolve([]),
    buildHabits(habitSource, today),
  ])

  const childrenOf = new Map<string, SourceTask[]>()
  for (const task of goalTasks)
    if (task.parentId !== undefined) childrenOf.set(task.parentId, [...(childrenOf.get(task.parentId) ?? []), task])

  const weekSteps: Step[] = []
  const monthSteps: Step[] = []
  const goals: Goal[] = goalTasks
    .filter((task) => task.parentId === undefined && !task.done)
    .map((goal) => {
      const title = withoutEmoji(goal.title)
      const steps = (childrenOf.get(goal.id) ?? []).sort(byDue)
      const open = steps.filter((step) => !step.done)
      for (const step of open) {
        if (step.due === undefined || step.due > monthEnd) continue
        const entry = {
          id: step.id,
          listId: step.listId,
          title: withoutEmoji(step.title),
          due: step.due,
          goalId: goal.id,
          goalTitle: title,
          overdue: step.due < today,
        }
        ;(step.due <= weekEnd ? weekSteps : monthSteps).push(entry)
      }
      const lateDays = Math.max(0, ...open.map((step) => (step.due === undefined ? 0 : daysBetween(step.due, today))))
      const daysLeft = goal.due === undefined ? undefined : daysBetween(today, goal.due)
      const next = open[0]
      return {
        id: goal.id,
        listId: goal.listId,
        title,
        due: goal.due,
        daysLeft,
        stepsDone: steps.length - open.length,
        stepsTotal: steps.length,
        steps: steps.map((step) => ({ id: step.id, listId: step.listId, title: withoutEmoji(step.title), due: step.due, done: step.done })),
        nextStep: next ? withoutEmoji(next.title) : undefined,
        nextStepDue: next?.due,
        status: goalStatus(daysLeft, lateDays, steps.length - open.length, steps.length),
      }
    })

  const openTopLevel = (list: SourceTask[]): Task[] =>
    list
      .filter((task) => !task.done && !task.recurring && task.parentId === undefined)
      .map((task) => ({ id: task.id, listId: task.listId, title: withoutEmoji(task.title), due: task.due }))
      .sort(byDue)

  return {
    today,
    weekStart,
    weekEnd,
    month: monthName(today),
    taskApp: tasks.kind,
    weekSteps: weekSteps.sort(byDue),
    weekTasks: openTopLevel(weekList).filter((task) => task.due === undefined || task.due <= weekEnd),
    monthSteps: monthSteps.sort(byDue),
    // A month list often holds the coming months too; show only what belongs to this one.
    monthTasks: openTopLevel(monthList).filter((task) => task.due === undefined || task.due <= monthEnd),
    habitsFrom: habitSource.kind,
    habits,
    goals,
  }
}
