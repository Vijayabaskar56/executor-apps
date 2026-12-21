import { ArrowRight, CalendarCheck, Dumbbell, Footprints, ListPlus, MoonStar, Repeat, Target } from "lucide-react"
import type { Goal, Habit, Plan, Vitals } from "../../../schema.ts"
import { PageHeader, RefreshButton } from "@/app/shell.tsx"
import { SETTINGS_ID } from "@/app/sections.tsx"
import { MiniBars } from "@/components/charts/mini-bars.tsx"
import { Ring } from "@/components/charts/ring.tsx"
import { seriesColor } from "@/components/charts/theme.ts"
import { Streak, WeekDots } from "@/components/habit-parts.tsx"
import { QuickAdd } from "@/components/quick-add.tsx"
import { TaskItem, TaskList } from "@/components/task-item.tsx"
import { ButtonLink } from "@/components/ui/button.tsx"
import { Check } from "@/components/ui/check.tsx"
import { EmptyState, ErrorState } from "@/components/ui/empty-state.tsx"
import { Panel, Section, Skeleton } from "@/components/ui/layout.tsx"
import { Stat } from "@/components/ui/stat.tsx"
import { asGoalStatus, Status } from "@/components/ui/status.tsx"
import { refreshPlan } from "@backend"
import { setTask, toggleHabit } from "@/lib/actions.ts"
import { cn } from "@/lib/cn.ts"
import { useSetup, usePlan, useVitals } from "@/lib/data.tsx"
import { addDays, count, daysBetween, decimal, dueLabel, hoursAndMinutes, longDay, plural, shortDay, taskAppName, weekday, weekdayName } from "@/lib/format.ts"
import { goalIcon, habitIcon, Icon } from "@/lib/icons.tsx"
import { isPending } from "@/lib/project.ts"
import { monthEndOf } from "../../../dates.ts"
import { hrefFor } from "@/lib/route.ts"

const DAYS_A_WEEK = 7

/** This week's seven days, Monday first, with one value each; a day the phone sent nothing stays empty. */
function weekOf(entries: readonly { day: string; value: number }[], weekStart: string) {
  const byDay = new Map(entries.map((entry) => [entry.day, entry.value]))
  return Array.from({ length: DAYS_A_WEEK }, (_, index) => {
    const day = addDays(weekStart, index)
    return { day, value: byDay.get(day) }
  })
}

const MAX_HABIT_CHIPS = 6

function HabitsStat({ habits }: { habits: readonly Habit[] }) {
  const done = habits.filter((habit) => habit.doneToday).length
  // Six chips fit the narrowest tile; the rest collapse into a count.
  const shown = habits.length > MAX_HABIT_CHIPS ? MAX_HABIT_CHIPS - 1 : habits.length
  const hidden = habits.length - shown
  if (habits.length === 0) {
    return <Stat label="Habits today" icon={CalendarCheck} value="–" note="Add a habit on Life" href={hrefFor("life")} />
  }
  return (
    <Stat
      label="Habits today"
      icon={CalendarCheck}
      value={count(done)}
      unit={`of ${habits.length}`}
      note={done === habits.length ? "All done for today" : `${habits.length - done} to go`}
      href={hrefFor("life")}
    >
      <div className="flex h-8 items-center gap-1.5 overflow-hidden">
        {habits.slice(0, shown).map((habit) => (
          <span
            key={habit.id}
            title={habit.name}
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-200",
              habit.doneToday ? "bg-primary text-on-primary" : "bg-inset text-ink-3",
            )}
          >
            <Icon icon={habitIcon(habit.name)} size={14} />
          </span>
        ))}
        {hidden > 0 && (
          <span className="tabular grid h-7 shrink-0 place-items-center rounded-full bg-inset px-2 text-xs text-ink-2">
            +{hidden}
          </span>
        )}
      </div>
    </Stat>
  )
}

interface DayBarsProps {
  entries: { day: string; value: number | undefined }[]
  todayIndex: number
  format: (value: number) => string
  label: string
}

function DayBars({ entries, todayIndex, format, label }: DayBarsProps) {
  return (
    <MiniBars
      values={entries.map((entry) => entry.value)}
      titles={entries.map((entry) => `${weekday(entry.day)} ${shortDay(entry.day)}: ${entry.value === undefined ? "nothing sent" : format(entry.value)}`)}
      highlight={todayIndex}
      color={seriesColor.blue}
      label={label}
    />
  )
}

function HealthStats({ plan, vitals }: { plan: Plan; vitals: Vitals | undefined }) {
  const todayIndex = daysBetween(plan.weekStart, plan.today)
  const steps = vitals && weekOf(vitals.stepsByDay.map((entry) => ({ day: entry.day, value: entry.steps })), plan.weekStart)
  const sleep = vitals && weekOf(vitals.sleepByDay.map((entry) => ({ day: entry.day, value: entry.hours })), plan.weekStart)
  const week = vitals?.week
  const noPhone = vitals !== undefined && vitals.lastSent === undefined
  return (
    <>
      <Stat
        label="Steps"
        icon={Footprints}
        value={week?.stepsAvg === undefined ? "–" : count(week.stepsAvg)}
        note={noPhone ? "Connect a phone in Settings" : "a day this week"}
        href={hrefFor(noPhone ? SETTINGS_ID : "health")}
      >
        {steps === undefined ? <Skeleton className="h-8" /> : <DayBars entries={steps} todayIndex={todayIndex} format={(value) => `${count(value)} steps`} label="Steps per day this week" />}
      </Stat>
      <Stat
        label="Sleep"
        icon={MoonStar}
        value={week?.sleepAvg === undefined ? "–" : hoursAndMinutes(week.sleepAvg)}
        note={noPhone ? "Connect a phone in Settings" : "a night this week"}
        href={hrefFor(noPhone ? SETTINGS_ID : "health")}
      >
        {sleep === undefined ? <Skeleton className="h-8" /> : <DayBars entries={sleep} todayIndex={todayIndex} format={hoursAndMinutes} label="Sleep per night this week" />}
      </Stat>
      <Stat
        label="Workouts"
        icon={Dumbbell}
        value={week === undefined ? "–" : count(week.workouts)}
        unit={week === undefined ? undefined : "this week"}
        note={vitals && workoutNote(vitals)}
        href={hrefFor(noPhone ? SETTINGS_ID : "health")}
      >
        {week !== undefined && <WorkoutPips done={week.workouts} />}
      </Stat>
    </>
  )
}

/** Runs and distance when there were runs this week, else the month's workouts for context. */
function workoutNote(vitals: Vitals) {
  if (vitals.lastSent === undefined) return "Connect a phone in Settings"
  if (vitals.week.runs > 0) return `${plural(vitals.week.runs, "run")}, ${decimal(vitals.week.runKm)} km`
  return `${plural(vitals.month.workouts, "workout")} this month`
}

/** "20 days left in December", counting today. */
function monthLeft(plan: Plan) {
  const left = daysBetween(plan.today, monthEndOf(plan.today)) + 1
  return `${plural(left, "day")} left in ${plan.month}`
}

/** A pip per workout this week, up to a week's worth, so the tile matches its neighbours' height. */
function WorkoutPips({ done }: { done: number }) {
  return (
    <div role="img" aria-label={`${plural(done, "workout")} this week`} className="flex h-8 items-end gap-1">
      {Array.from({ length: DAYS_A_WEEK }, (_, index) => (
        <span
          // Fixed slots, one per possible workout; their order is their identity.
          key={index}
          className={cn("h-3 min-w-0 flex-1 rounded-[3px] transition-colors duration-300", index < done ? "bg-series-blue" : "bg-inset")}
        />
      ))}
    </div>
  )
}

function HabitRow({ habit, plan }: { habit: Habit; plan: Plan }) {
  return (
    <li className="flex items-center gap-3 border-line py-3 not-first:border-t">
      <Check size="lg" checked={habit.doneToday} onChange={(done) => toggleHabit(habit, done)} label={`${habit.name}, today`} disabled={isPending(habit.id)} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
          <Icon icon={habitIcon(habit.name)} size={15} className="shrink-0 text-ink-2" />
          <span className="truncate">{habit.name}</span>
        </p>
        <p className="tabular mt-0.5 flex items-center gap-2 text-[13px] text-ink-3">
          <span>
            {habit.weekDone} of {habit.weekTarget} this week
          </span>
          <Streak habit={habit} />
        </p>
      </div>
      <div className="hidden min-[440px]:block">
        <WeekDots habit={habit} weekStart={plan.weekStart} today={plan.today} />
      </div>
    </li>
  )
}

function Habits({ plan }: { plan: Plan }) {
  if (plan.habits.length === 0) {
    const where = plan.habitsFrom === "ticktick" ? "Habits you keep in TickTick show here to tick each day." : "Add the habits you want to keep, and tick them here each day."
    return (
      <Section title="Habits">
        <EmptyState
          icon={Repeat}
          action={
            plan.habitsFrom === "app" ? (
              <ButtonLink href={hrefFor("life")} variant="outline">
                Add a habit
              </ButtonLink>
            ) : undefined
          }
        >
          {where}
        </EmptyState>
      </Section>
    )
  }
  return (
    <Section title="Habits" note="tap to tick today">
      <Panel className="py-1">
        <ul>
          {plan.habits.map((habit) => (
            <HabitRow key={habit.id} habit={habit} plan={plan} />
          ))}
        </ul>
      </Panel>
    </Section>
  )
}

function ThisWeek({ plan, weekList }: { plan: Plan; weekList: string | undefined }) {
  const open = plan.weekSteps.length + plan.weekTasks.length
  const allClear = open === 0
  return (
    <Section title="This week" note={allClear ? undefined : `${open} open`}>
      {allClear && weekList === undefined && (
        <EmptyState icon={CalendarCheck}>Nothing due this week. Steps you date this week show here.</EmptyState>
      )}
      {allClear && weekList !== undefined && (
        <p className="pb-2.5 text-[13px] text-ink-3">Nothing open this week. Add a task below, or take the evening off.</p>
      )}
      <TaskList>
        {plan.weekSteps.map((step) => (
          <TaskItem
            key={step.id}
            title={step.title}
            due={step.due}
            today={plan.today}
            context={step.goalTitle}
            onToggle={(done) => setTask(plan, step, done)}
          />
        ))}
        {plan.weekTasks.map((task) => (
          <TaskItem
            key={task.id}
            title={task.title}
            due={task.due}
            today={plan.today}
            context={weekList}
            disabled={isPending(task.id)}
            onToggle={(done) => setTask(plan, task, done)}
          />
        ))}
      </TaskList>
      {weekList === undefined ? (
        <p className="mt-2 flex items-center gap-1.5 border-t border-line pt-2.5 text-[13px] text-ink-3">
          <Icon icon={ListPlus} size={14} className="shrink-0" />
          <span>
            To add tasks from here, choose a week list in{" "}
            <a href={hrefFor(SETTINGS_ID)} className="font-medium text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-ink">
              Settings
            </a>
            .
          </span>
        </p>
      ) : (
        <QuickAdd />
      )}
    </Section>
  )
}

function LaterThisMonth({ plan, monthList }: { plan: Plan; monthList: string | undefined }) {
  const open = plan.monthSteps.length + plan.monthTasks.length
  if (open === 0) return null
  return (
    <Section title={`Later in ${plan.month}`} note={`${open} open`}>
      <TaskList>
        {plan.monthSteps.map((step) => (
          <TaskItem
            key={step.id}
            title={step.title}
            due={step.due}
            today={plan.today}
            context={step.goalTitle}
            onToggle={(done) => setTask(plan, step, done)}
          />
        ))}
        {plan.monthTasks.map((task) => (
          <TaskItem key={task.id} title={task.title} due={task.due} today={plan.today} context={monthList} onToggle={(done) => setTask(plan, task, done)} />
        ))}
      </TaskList>
    </Section>
  )
}

function GoalRow({ goal, today }: { goal: Goal; today: string }) {
  return (
    <li className="border-line not-first:border-t">
      <a href={hrefFor("life")} className="group -mx-2 flex items-center gap-3 rounded-control px-2 py-3 transition-colors duration-150 hover:bg-inset">
        <Ring value={goal.stepsDone} total={goal.stepsTotal} size={40} label={`${goal.stepsDone} of ${goal.stepsTotal} steps done`}>
          <Icon icon={goalIcon(goal.title)} size={16} className="text-ink-2" />
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="flex items-center justify-between gap-3">
            <span className="truncate text-sm font-medium text-ink">{goal.title}</span>
            <Status status={asGoalStatus(goal.status)} className="shrink-0" />
          </p>
          <p className="mt-0.5 flex items-center justify-between gap-3 text-[13px] text-ink-3">
            <span className="truncate">{goal.nextStep === undefined ? "Add a step to plan what comes next" : `Next: ${goal.nextStep}`}</span>
            {goal.nextStepDue !== undefined && <span className="tabular shrink-0 whitespace-nowrap">{dueLabel(goal.nextStepDue, today)}</span>}
          </p>
        </div>
      </a>
    </li>
  )
}

function Goals({ plan, goalsList }: { plan: Plan; goalsList: string | undefined }) {
  const app = taskAppName(plan.taskApp)
  return (
    <Section
      title="Goals"
      note={plan.goals.length === 0 ? undefined : count(plan.goals.length)}
      action={
        plan.goals.length === 0 ? undefined : (
          <a href={hrefFor("life")} className="inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 transition-colors duration-150 hover:text-ink">
            All steps
            <Icon icon={ArrowRight} size={14} />
          </a>
        )
      }
    >
      {plan.goals.length === 0 ? (
        <EmptyState icon={Target}>
          Add a task to {goalsList === undefined ? "your goals list" : `"${goalsList}"`} in {app} and it shows here as a goal; its subtasks are the steps.
        </EmptyState>
      ) : (
        <ul>
          {plan.goals.map((goal) => (
            <GoalRow key={goal.id} goal={goal} today={plan.today} />
          ))}
        </ul>
      )}
    </Section>
  )
}

function HomeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your plan">
      <Skeleton className="mb-2 h-8 w-64" />
      <Skeleton className="mb-6 h-5 w-80 max-w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Skeleton className="h-[148px] rounded-panel" />
        <Skeleton className="h-[148px] rounded-panel" />
        <Skeleton className="h-[148px] rounded-panel" />
        <Skeleton className="h-[148px] rounded-panel" />
      </div>
      <Skeleton className="mt-8 h-80 rounded-panel" />
    </div>
  )
}

/** Today and this week at a glance: what to tick now, and how it feeds the year. */
export function Home() {
  const { data: plan, error } = usePlan()
  const vitals = useVitals().data
  const lists = useSetup().data?.lists

  if (plan === undefined) {
    if (error === undefined) return <HomeSkeleton />
    return (
      <>
        <PageHeader title="Home" />
        <ErrorState what="your plan" message={error} onRetry={refreshPlan} />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={`${weekdayName(plan.today)}, ${longDay(plan.today)}`}
        subtitle={
          <>
            Week of {shortDay(plan.weekStart)} to {shortDay(plan.weekEnd)}
            <span className="text-ink-3"> · {monthLeft(plan)}</span>
          </>
        }
        actions={<RefreshButton />}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <HabitsStat habits={plan.habits} />
        <HealthStats plan={plan} vitals={vitals} />
      </div>

      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-8">
          <Habits plan={plan} />
          <ThisWeek plan={plan} weekList={lists?.week?.name} />
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <Goals plan={plan} goalsList={lists?.goals?.name} />
          <LaterThisMonth plan={plan} monthList={lists?.month?.name} />
        </div>
      </div>
    </>
  )
}
