import { ListPlus } from "lucide-react"
import type { Goal, Plan } from "../../../../schema.ts"
import { Ring } from "@/components/charts/ring.tsx"
import { TaskItem, TaskList } from "@/components/task-item.tsx"
import { Panel } from "@/components/ui/layout.tsx"
import { Rolling } from "@/components/ui/number.tsx"
import { asGoalStatus, Status } from "@/components/ui/status.tsx"
import { setTask } from "@/lib/actions.ts"
import { cn } from "@/lib/cn.ts"
import { daysLeftLabel, shortDay, taskAppName } from "@/lib/format.ts"
import { goalIcon, Icon } from "@/lib/icons.tsx"

/** "14 Mar", with the year when it is not this year's, so a date a year out is not read as next month. */
function dueDate(due: string, today: string) {
  return due.slice(0, 4) === today.slice(0, 4) ? shortDay(due) : `${shortDay(due)} ${due.slice(0, 4)}`
}

function DueLine({ goal, today }: { goal: Goal; today: string }) {
  if (goal.due === undefined) return <span>No due date</span>
  const over = goal.daysLeft !== undefined && goal.daysLeft < 0
  return (
    <span>
      Due {dueDate(goal.due, today)}
      {goal.daysLeft !== undefined && <span className={cn(over && "font-medium text-ink")}> · {daysLeftLabel(goal.daysLeft)}</span>}
    </span>
  )
}

/** A bar under the title; the ring already shows the share, this shows it against the full width. */
function ProgressBar({ done, total }: { done: number; total: number }) {
  const share = total > 0 ? Math.min(done / total, 1) : 0
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-inset" aria-hidden="true">
      <div className="h-full rounded-full bg-ink transition-[width] duration-500 ease-out-quart" style={{ width: `${share * 100}%` }} />
    </div>
  )
}

/** One goal: its status, due day and progress, and every step to tick. Done steps stay, struck through. */
export function GoalCard({ goal, plan }: { goal: Goal; plan: Plan }) {
  return (
    <Panel className="min-w-0">
      <div className="flex items-start gap-3">
        <Ring value={goal.stepsDone} total={goal.stepsTotal} size={44} label={`${goal.stepsDone} of ${goal.stepsTotal} steps done`}>
          <Icon icon={goalIcon(goal.title)} size={18} className="text-ink-2" />
        </Ring>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[15px] leading-5 font-medium text-ink">{goal.title}</h3>
            <Status status={asGoalStatus(goal.status)} className="shrink-0" />
          </div>
          <p className="tabular mt-1 text-[13px] text-ink-2">
            <DueLine goal={goal} today={plan.today} />
          </p>
        </div>
      </div>

      {goal.stepsTotal > 0 && (
        <div className="mt-4">
          <p className="tabular mb-1.5 flex justify-between text-xs text-ink-3">
            <span>
              <Rolling value={goal.stepsDone} /> of {goal.stepsTotal} steps
            </span>
            <span>{Math.round((goal.stepsDone / goal.stepsTotal) * 100)}%</span>
          </p>
          <ProgressBar done={goal.stepsDone} total={goal.stepsTotal} />
        </div>
      )}

      <div className="mt-4 border-t border-line pt-1">
        {goal.steps.length === 0 ? (
          <p className="flex items-start gap-2 pt-2.5 text-[13px] text-ink-3">
            <Icon icon={ListPlus} size={15} className="mt-px shrink-0" />
            Break it into steps: add subtasks to this goal in {taskAppName(plan.taskApp)}, and date them to see them on Home.
          </p>
        ) : (
          <TaskList label={`${goal.title}, steps`}>
            {goal.steps.map((step) => (
              <TaskItem
                key={step.id}
                title={step.title}
                done={step.done}
                due={step.due}
                today={plan.today}
                onToggle={(done) => setTask(plan, step, done)}
              />
            ))}
          </TaskList>
        )}
      </div>
    </Panel>
  )
}
