import { Plus, Repeat, Target } from "lucide-react"
import { type FormEvent, useState } from "react"
import type { Habit, Plan } from "../../../schema.ts"
import { PageHeader, RefreshButton } from "@/app/shell.tsx"
import { Button } from "@/components/ui/button.tsx"
import { Dialog } from "@/components/ui/dialog.tsx"
import { EmptyState, ErrorState } from "@/components/ui/empty-state.tsx"
import { Field, Input, Select } from "@/components/ui/input.tsx"
import { Section, Skeleton } from "@/components/ui/layout.tsx"
import { refreshPlan } from "@backend"
import { addHabit, archiveHabit } from "@/lib/actions.ts"
import { usePlan, useSetup } from "@/lib/data.tsx"
import { count, taskAppName } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"
import { DAILY } from "@/lib/project.ts"
import { GoalCard } from "./life/goal-card.tsx"
import { HabitCard } from "./life/habit-card.tsx"

const MAX_HABIT_NAME = 80

function Goals({ plan, goalsList }: { plan: Plan; goalsList: string | undefined }) {
  const app = taskAppName(plan.taskApp)
  if (plan.goals.length === 0) {
    return (
      <Section title="Goals">
        <EmptyState icon={Target} title="No goals yet">
          Each task you add to {goalsList === undefined ? "your goals list" : `"${goalsList}"`} in {app} becomes a goal here, and its subtasks
          become the steps.
        </EmptyState>
      </Section>
    )
  }
  const done = plan.goals.reduce((sum, goal) => sum + goal.stepsDone, 0)
  const total = plan.goals.reduce((sum, goal) => sum + goal.stepsTotal, 0)
  return (
    <Section title="Goals" note={total === 0 ? undefined : `${count(done)} of ${count(total)} steps done`}>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {plan.goals.map((goal) => (
          <GoalCard key={goal.id} goal={goal} plan={plan} />
        ))}
      </div>
    </Section>
  )
}

/** Names a new habit and how often it is asked for. The name clears at once; it comes back if the save fails. */
function AddHabit() {
  const [name, setName] = useState("")
  const [perWeek, setPerWeek] = useState(DAILY)

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = name.trim()
    if (text === "") return
    setName("")
    void addHabit({ name: text, perWeek }).then((saved) => {
      if (!saved) setName((current) => (current === "" ? text : current))
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-panel border border-dashed border-line-strong p-3" aria-label="Add a habit">
      <div className="min-w-40 flex-1">
        <Field label="New habit">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Such as Drink water" maxLength={MAX_HABIT_NAME} enterKeyHint="done" />
        </Field>
      </div>
      <div className="w-32">
        <Field label="How often">
          <Select value={perWeek} onChange={(event) => setPerWeek(Number(event.target.value))}>
            <option value={DAILY}>Every day</option>
            {[6, 5, 4, 3, 2, 1].map((times) => (
              <option key={times} value={times}>
                {times}× a week
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Button type="submit" variant="primary" size="lg" disabled={name.trim() === ""}>
        <Icon icon={Plus} size={15} />
        Add
      </Button>
    </form>
  )
}

function ArchiveDialog({ habit, onClose }: { habit: Habit | undefined; onClose: () => void }) {
  return (
    <Dialog
      open={habit !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={habit === undefined ? "Archive habit" : `Archive ${habit.name}?`}
      description="It leaves Home and Life. Its history is kept, so nothing you ticked is lost."
    >
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="lg" onClick={onClose}>
          Keep it
        </Button>
        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            if (habit !== undefined) void archiveHabit(habit)
            onClose()
          }}
        >
          Archive
        </Button>
      </div>
    </Dialog>
  )
}

function Habits({ plan }: { plan: Plan }) {
  const [archiving, setArchiving] = useState<Habit>()
  const ownHabits = plan.habitsFrom === "app"
  const doneToday = plan.habits.filter((habit) => habit.doneToday).length
  const note = plan.habits.length === 0 ? undefined : `${count(doneToday)} of ${count(plan.habits.length)} done today`
  return (
    <Section
      title="Habits"
      note={note}
      className="mt-10"
      action={ownHabits ? undefined : <span className="text-[13px] text-ink-3">Managed in TickTick</span>}
    >
      {plan.habits.length === 0 && (
        <EmptyState icon={Repeat} className="mb-3">
          {ownHabits
            ? "Add a habit below. Tick it each day and its streak and 16-week history build up here."
            : "Habits you keep in TickTick show here. Add one there, then refresh."}
        </EmptyState>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {plan.habits.map((habit) => (
          <HabitCard key={habit.id} habit={habit} today={plan.today} onArchive={ownHabits ? setArchiving : undefined} />
        ))}
      </div>
      {ownHabits && (
        <div className="mt-3">
          <AddHabit />
        </div>
      )}
      <ArchiveDialog habit={archiving} onClose={() => setArchiving(undefined)} />
    </Section>
  )
}

function LifeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your plan">
      <Skeleton className="mb-2.5 h-5 w-40" />
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-panel" />
        <Skeleton className="h-80 rounded-panel" />
      </div>
    </div>
  )
}

/** Every goal with its steps, and each habit over the last weeks. */
export function Life() {
  const { data: plan, error } = usePlan()
  const goalsList = useSetup().data?.lists.goals?.name
  const header = <PageHeader title="Life" subtitle="How this week and month feed the year" actions={<RefreshButton />} />

  if (plan === undefined) {
    return (
      <>
        {header}
        {error === undefined ? <LifeSkeleton /> : <ErrorState what="your plan" message={error} onRetry={refreshPlan} />}
      </>
    )
  }

  return (
    <>
      {header}
      <Goals plan={plan} goalsList={goalsList} />
      <Habits plan={plan} />
    </>
  )
}
