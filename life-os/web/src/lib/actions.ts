// What a tap does. Each action shows its result at once, tells the user when the server refuses
// it (the change is taken back by then), and offers Undo where a row disappears.

import {
  addHabit as addHabitOnServer,
  addTask,
  archiveHabit as archiveHabitOnServer,
  type BodyEntry,
  logBody,
  rememberRemoved,
  saveSetup,
  setHabit,
  setTaskDone,
} from "@backend"
import { toast } from "sonner"
import type { Plan, SaveSetup } from "../../../schema.ts"
import { findRemovable, type NewHabit } from "./project.ts"

const reason = (error: unknown) => (error instanceof Error ? error.message : "Try again in a moment.")

export function toggleHabit(habit: { id: string; name: string }, done: boolean, day?: string) {
  setHabit(day === undefined ? { habitId: habit.id, done } : { habitId: habit.id, day, done }).catch((error: unknown) => {
    toast.error(`Could not save "${habit.name}"`, { description: reason(error) })
  })
}

/** Completes or reopens a goal step or a week or month task in the task app. */
export function setTask(plan: Plan, task: { id: string; title: string }, done: boolean) {
  if (done) rememberRemoved(task.id, findRemovable(plan, task.id))
  setTaskDone({ taskId: task.id, done }).then(
    () => {
      if (!done) return
      toast(`Done: ${task.title}`, {
        action: { label: "Undo", onClick: () => setTask(plan, task, false) },
      })
    },
    (error: unknown) => {
      toast.error(done ? `Could not complete "${task.title}"` : `Could not reopen "${task.title}"`, { description: reason(error) })
    },
  )
}

/** Adds a task to the week list. Resolves to whether it was saved, so the form can keep the text on failure. */
export async function addWeekTask(title: string): Promise<boolean> {
  try {
    await addTask({ title })
    return true
  } catch (error) {
    toast.error(`Could not add "${title}"`, { description: reason(error) })
    return false
  }
}

/** Saves weight, sleep or resting heart rate to the body log. Resolves to whether it was saved. */
export async function saveBody(entry: BodyEntry): Promise<boolean> {
  try {
    await logBody(entry)
    toast("Saved to your body log")
    return true
  } catch (error) {
    toast.error("Could not save the entry", { description: reason(error) })
    return false
  }
}

/** Adds one of Personal OS's own habits. Resolves to whether it was saved. */
export async function addHabit(habit: NewHabit): Promise<boolean> {
  try {
    await addHabitOnServer(habit)
    return true
  } catch (error) {
    toast.error(`Could not add "${habit.name}"`, { description: reason(error) })
    return false
  }
}

export async function archiveHabit(habit: { id: string; name: string }) {
  try {
    await archiveHabitOnServer(habit.id)
    toast(`Archived ${habit.name}`, { description: "Its history is kept." })
  } catch (error) {
    toast.error(`Could not archive "${habit.name}"`, { description: reason(error) })
  }
}

/** Saves Settings. Resolves to whether they were saved. */
export async function saveSettings(choice: SaveSetup): Promise<boolean> {
  try {
    await saveSetup(choice)
    toast("Settings saved", { description: "Reading your lists now." })
    return true
  } catch (error) {
    toast.error("Could not save Settings", { description: reason(error) })
    return false
  }
}
