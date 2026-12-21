import { type TaskApp, refreshSetup, useLists } from "@backend"
import { Check as CheckIcon, CircleCheck, CircleDashed, HeartPulse, ListChecks, Plug, RefreshCw } from "lucide-react"
import { type FormEvent, type ReactNode, useState } from "react"
import type { List, Setup } from "../../../schema.ts"
import { PageHeader } from "@/app/shell.tsx"
import { Button } from "@/components/ui/button.tsx"
import { EmptyState } from "@/components/ui/empty-state.tsx"
import { Field, Select } from "@/components/ui/input.tsx"
import { Panel, Skeleton } from "@/components/ui/layout.tsx"
import { Segmented } from "@/components/ui/segmented.tsx"
import { saveSettings } from "@/lib/actions.ts"
import { cn } from "@/lib/cn.ts"
import { useSetup } from "@/lib/data.tsx"
import { ago, taskAppName } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"

const TASK_APPS: readonly { value: TaskApp; label: string }[] = [
  { value: "ticktick", label: "TickTick" },
  { value: "todoist", label: "Todoist" },
]

/** The server counts days in UTC until a timezone is saved, so that is always offered. */
const SERVER_DEFAULT_TIMEZONE = "UTC"

const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Every IANA timezone the browser knows, with the chosen one kept even when the list lacks it (an alias, say). */
function timezoneOptions(chosen: string) {
  const known = Intl.supportedValuesOf("timeZone")
  return [...new Set([...known, SERVER_DEFAULT_TIMEZONE, chosen])].sort()
}

/** The number in a circle before each step; a tick once the step is done. */
function StepMark({ number, done }: { number: number; done: boolean }) {
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold transition-colors duration-200",
        done ? "bg-primary text-on-primary" : "bg-inset text-ink-2",
      )}
      aria-hidden="true"
    >
      {done ? <Icon icon={CheckIcon} size={14} /> : number}
    </span>
  )
}

interface StepProps {
  number: number
  title: string
  done: boolean
  /** One line under the title saying what the step is for. */
  intro: ReactNode
  optional?: boolean
  action?: ReactNode
  children: ReactNode
}

function Step({ number, title, done, intro, optional = false, action, children }: StepProps) {
  return (
    <Panel className="min-w-0 p-5">
      <header className="flex items-start gap-3">
        <StepMark number={number} done={done} />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-baseline gap-x-2 text-[15px] leading-7 font-semibold text-ink">
            {title}
            {optional && <span className="text-[13px] font-normal text-ink-3">Optional</span>}
            <span className="sr-only">{done ? ", done" : ""}</span>
          </h2>
          <p className="mt-0.5 text-[13px] text-ink-2">{intro}</p>
        </div>
        {action}
      </header>
      <div className="mt-4 sm:pl-10">{children}</div>
    </Panel>
  )
}

/** Linked or not, said with an icon and a word so it never rests on colour alone. */
function LinkState({ linked }: { linked: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap", linked ? "text-ink" : "text-ink-3")}>
      <Icon icon={linked ? CircleCheck : CircleDashed} size={14} className={linked ? "text-good" : undefined} />
      {linked ? "Linked" : "Not linked"}
    </span>
  )
}

interface ServiceRowProps {
  name: string
  /** Where it runs or what it needs, such as "Android, HC Webhook app". */
  detail: ReactNode
  linked: boolean
}

function ServiceRow({ name, detail, linked }: ServiceRowProps) {
  return (
    <li className="flex items-center gap-3 border-line py-3 not-first:border-t">
      <span className="grid size-9 shrink-0 place-items-center rounded-control bg-inset text-sm font-semibold text-ink-2" aria-hidden="true">
        {name.charAt(0)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{name}</p>
        <p className="mt-0.5 text-[13px] text-ink-3">{detail}</p>
      </div>
      <LinkState linked={linked} />
    </li>
  )
}

function ConnectTaskApp({ setup }: { setup: Setup }) {
  const anyLinked = setup.linked.ticktick || setup.linked.todoist
  return (
    <Step
      number={1}
      title="Connect a task app"
      done={anyLinked}
      intro="Goals, steps and this week's tasks come from TickTick or Todoist."
      action={
        <Button variant="outline" size="sm" onClick={refreshSetup}>
          <Icon icon={RefreshCw} size={14} />
          Refresh
        </Button>
      }
    >
      <ul>
        <ServiceRow name="TickTick" detail="Tasks, lists and habits" linked={setup.linked.ticktick} />
        <ServiceRow name="Todoist" detail="Tasks and projects; habits are kept here" linked={setup.linked.todoist} />
      </ul>
      <p className="mt-2 flex items-start gap-2 rounded-control bg-inset/70 px-3 py-2.5 text-[13px] text-ink-2">
        <Icon icon={Plug} size={15} className="mt-px shrink-0 text-ink-3" />
        <span>
          Accounts are linked on this app's page in Executor, under <span className="font-medium text-ink">Accounts</span>. Link one there, then
          press Refresh.
        </span>
      </p>
    </Step>
  )
}

/** Options for one list picker; the goals list is left out of the others, since the plan would ignore it there. */
function ListOptions({ lists, exclude }: { lists: readonly List[]; exclude?: string }) {
  return lists
    .filter((list) => list.id !== exclude)
    .map((list) => (
      <option key={list.id} value={list.id}>
        {list.name}
      </option>
    ))
}

interface ListFormProps {
  setup: Setup
  taskApp: TaskApp
  lists: readonly List[]
}

/** The lists and timezone for one task app. It mounts per app, so switching apps starts its picks afresh. */
function ListForm({ setup, taskApp, lists }: ListFormProps) {
  const saved = setup.taskApp === taskApp ? setup.lists : {}
  const [goals, setGoals] = useState(saved.goals?.id ?? "")
  const [month, setMonth] = useState(saved.month?.id ?? "")
  const [week, setWeek] = useState(saved.week?.id ?? "")
  const [timezone, setTimezone] = useState(setup.timezone ?? browserTimezone())
  const [saving, setSaving] = useState(false)
  const app = taskAppName(taskApp)
  const listWord = taskApp === "todoist" ? "project" : "list"

  function chooseGoals(id: string) {
    setGoals(id)
    // A month or week list equal to the goals list would be ignored by the plan, so it is cleared.
    if (month === id) setMonth("")
    if (week === id) setWeek("")
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (goals === "" || saving) return
    setSaving(true)
    await saveSettings({
      timezone,
      taskApp,
      goalsList: goals,
      ...(month === "" ? {} : { monthList: month }),
      ...(week === "" ? {} : { weekList: week }),
    })
    setSaving(false)
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Goals" hint="Required">
          <Select value={goals} onChange={(event) => chooseGoals(event.target.value)} required>
            <option value="" disabled>
              Choose a {listWord}
            </option>
            <ListOptions lists={lists} />
          </Select>
        </Field>
        <Field label="Timezone" hint="Days start at midnight here">
          <Select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
            {timezoneOptions(timezone).map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="This month" hint="Optional">
          <Select value={month} onChange={(event) => setMonth(event.target.value)}>
            <option value="">None</option>
            <ListOptions lists={lists} exclude={goals} />
          </Select>
        </Field>
        <Field label="This week" hint="Optional, quick add goes here">
          <Select value={week} onChange={(event) => setWeek(event.target.value)}>
            <option value="">None</option>
            <ListOptions lists={lists} exclude={goals} />
          </Select>
        </Field>
      </div>
      <p className="flex items-start gap-2 text-[13px] text-ink-2">
        <Icon icon={ListChecks} size={15} className="mt-px shrink-0 text-ink-3" />
        <span>
          Each top-level task in the goals {listWord} is a goal, and its subtasks are the steps. Give a goal and its steps due dates to see
          how it is going.
        </span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[13px] text-ink-3">
          {taskApp === "ticktick" ? "Habits come from TickTick's own habits." : `${app} has no habits, so Personal OS keeps them; add them on Life.`}
        </p>
        <Button type="submit" variant="primary" size="lg" disabled={goals === "" || saving}>
          {saving ? "Saving" : "Save"}
        </Button>
      </div>
    </form>
  )
}

/** Loads one app's lists, then shows the form for them. */
function ListPicker({ setup, taskApp }: { setup: Setup; taskApp: TaskApp }) {
  const { data: lists, error } = useLists(taskApp)
  if (lists === undefined) {
    if (error !== undefined) {
      return (
        <EmptyState
          icon={RefreshCw}
          action={
            <Button variant="outline" onClick={refreshSetup}>
              Try again
            </Button>
          }
        >
          Could not read your {taskAppName(taskApp)} lists: {error}
        </EmptyState>
      )
    }
    return (
      <div className="grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label={`Reading your ${taskAppName(taskApp)} lists`}>
        {["goals", "timezone", "month", "week"].map((field) => (
          <Skeleton key={field} className="h-[62px]" />
        ))}
      </div>
    )
  }
  if (lists.length === 0) {
    return (
      <EmptyState icon={ListChecks}>
        {taskAppName(taskApp)} has no lists yet. Make one for your goals there, then press Refresh.
      </EmptyState>
    )
  }
  return <ListForm setup={setup} taskApp={taskApp} lists={lists} />
}

function linkedApps(setup: Setup) {
  return TASK_APPS.filter((app) => setup.linked[app.value])
}

function ChooseLists({ setup }: { setup: Setup }) {
  const linked = linkedApps(setup)
  const savedApp = linked.find((app) => app.value === setup.taskApp)?.value
  const [chosenApp, setChosenApp] = useState<TaskApp>()
  const taskApp = chosenApp ?? savedApp ?? linked[0]?.value
  return (
    <Step
      number={2}
      title="Choose your lists"
      done={setup.ready}
      intro="Pick where your goals live, and the lists for this month and this week."
      action={
        linked.length > 1 && taskApp !== undefined ? (
          <Segmented options={linked} value={taskApp} onChange={setChosenApp} label="Task app" className="max-sm:hidden" />
        ) : undefined
      }
    >
      {linked.length > 1 && taskApp !== undefined && (
        <Segmented options={linked} value={taskApp} onChange={setChosenApp} label="Task app" className="mb-4 sm:hidden" />
      )}
      {taskApp === undefined ? (
        <EmptyState icon={ListChecks}>Link TickTick or Todoist in step 1, and its lists show here to choose from.</EmptyState>
      ) : (
        <ListPicker key={taskApp} setup={setup} taskApp={taskApp} />
      )}
    </Step>
  )
}

function phoneDetail(phone: Setup["phones"]["healthConnect"], app: string) {
  const times = [
    phone.lastSent === undefined ? undefined : `last sent ${ago(phone.lastSent)}`,
    phone.lastTest === undefined ? undefined : `last test ${ago(phone.lastTest)}`,
  ].filter((time) => time !== undefined)
  if (times.length === 0) return `${app}, nothing received yet`
  return `${app}, ${times.join(", ")}`
}

function ConnectHealth({ setup }: { setup: Setup }) {
  const { healthConnect, appleHealth } = setup.phones
  return (
    <Step
      number={3}
      title="Connect your health"
      optional
      done={healthConnect.linked || appleHealth.linked}
      intro="Steps, sleep, workouts and weight, sent by an app on your phone."
    >
      <ul>
        <ServiceRow name="Health Connect" detail={phoneDetail(healthConnect, "Android with HC Webhook")} linked={healthConnect.linked} />
        <ServiceRow name="Apple Health" detail={phoneDetail(appleHealth, "iPhone with Health Auto Export")} linked={appleHealth.linked} />
      </ul>
      <p className="mt-2 flex items-start gap-2 rounded-control bg-inset/70 px-3 py-2.5 text-[13px] text-ink-2">
        <Icon icon={HeartPulse} size={15} className="mt-px shrink-0 text-ink-3" />
        <span>
          Link the phone account on this app's page in Executor, then open <span className="font-medium text-ink">Webhooks</span> for the URL
          and secret to paste into the phone app. Its Test button shows here as the last test.
        </span>
      </p>
    </Step>
  )
}

function SettingsSkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true" aria-label="Loading Settings">
      <Skeleton className="h-56 rounded-panel" />
      <Skeleton className="h-72 rounded-panel" />
    </div>
  )
}

/** The first-run steps and, later, the place to change them: task app, lists, timezone and phones. */
export function Settings() {
  const { data: setup } = useSetup()
  const subtitle = setup?.ready === false ? "Three steps and your week, month and year are in one place." : "What Personal OS reads, and from where."
  return (
    <>
      <PageHeader title="Settings" subtitle={subtitle} />
      {setup === undefined ? (
        <SettingsSkeleton />
      ) : (
        <div className="grid max-w-[760px] gap-3">
          <ConnectTaskApp setup={setup} />
          <ChooseLists setup={setup} />
          <ConnectHealth setup={setup} />
        </div>
      )}
    </>
  )
}
