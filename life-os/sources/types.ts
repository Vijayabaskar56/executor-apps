// What Personal OS needs from a task app. TickTick (sources/ticktick.ts) and Todoist
// (sources/todoist.ts) each implement it; plan.ts builds the week, month and goals from it
// without knowing which app answered.

/** A task as Personal OS sees it. Days are YYYY-MM-DD in the user's timezone. */
export type SourceTask = {
  id: string
  listId: string
  title: string
  /** The parent task's id for a subtask. */
  parentId?: string
  due?: string
  done: boolean
  /** A repeating task. The week list leaves these out: they are routines, not this week's work. */
  recurring: boolean
}

export type TaskSource = {
  readonly kind: "ticktick" | "todoist"
  /** Every list (TickTick) or project (Todoist) the user can add tasks to, in the app's order. */
  lists(): Promise<{ id: string; name: string }[]>
  /**
   * The open tasks in a list, and the completed subtasks of those open tasks, so a goal's
   * progress counts steps already done. Completed top-level tasks are not needed.
   */
  tasks(listId: string): Promise<SourceTask[]>
  /** One task by id, open or completed, or undefined when it does not exist. */
  task(taskId: string): Promise<SourceTask | undefined>
  /** Complete or reopen a task. */
  setDone(task: SourceTask, done: boolean): Promise<void>
  /** Add a task to a list, undated or due on a day. */
  add(listId: string, title: string, due?: string): Promise<SourceTask>
}

/** A habit and the days it was done, from TickTick or from Personal OS's own table. */
export type SourceHabit = {
  id: string
  name: string
  /** Times a week it asks for; 7 is daily. */
  perWeek: number
  /** Done days, YYYY-MM-DD, within the range asked for. */
  doneDays: Set<string>
}

export type HabitSource = {
  readonly kind: "ticktick" | "app"
  /** Active habits with their done days from `from` to `to`, both inclusive. */
  habits(from: string, to: string): Promise<SourceHabit[]>
  /** Mark a habit done or not done on a day. Safe to repeat. */
  setDay(habitId: string, day: string, done: boolean): Promise<void>
}
