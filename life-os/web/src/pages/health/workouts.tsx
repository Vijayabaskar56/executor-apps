import { ChevronDown } from "lucide-react"
import { useState } from "react"
import type { Session } from "../../../../schema.ts"
import { Button } from "@/components/ui/button.tsx"
import { Section } from "@/components/ui/layout.tsx"
import { cn } from "@/lib/cn.ts"
import { count, decimal, pace, plural, shortDay, weekday } from "@/lib/format.ts"
import { Icon, sessionIcon } from "@/lib/icons.tsx"

/** Workouts shown before "Show all". */
const FIRST_SHOWN = 8

/** Below this a recorded distance is GPS noise from an indoor or cut-short session, not a distance. */
const MIN_KM = 0.1

/** Pace is only worth reading for sessions on foot that covered at least this much. */
const PACE_MIN_KM = 1

/** Sessions where minutes per km means something; for a ride or a lift it does not. */
const ON_FOOT = new Set(["running", "walking", "hiking"])

/** How each session type the server sends reads in the list, when the phone gave it no name. */
const TYPE_LABELS: Record<string, string> = {
  running: "Run",
  strength: "Strength",
  walking: "Walk",
  cycling: "Ride",
  swimming: "Swim",
  yoga: "Yoga",
  hiking: "Hike",
  hiit: "HIIT",
}

const sessionTitle = (session: Session) => session.name ?? TYPE_LABELS[session.type] ?? "Workout"

function WorkoutRow({ session }: { session: Session }) {
  const km = session.km !== undefined && session.km >= MIN_KM ? session.km : undefined
  const showPace = km !== undefined && km >= PACE_MIN_KM && session.paceMinPerKm !== undefined && ON_FOOT.has(session.type)
  const details = [
    showPace && session.paceMinPerKm !== undefined ? pace(session.paceMinPerKm) : undefined,
    session.avgHr === undefined ? undefined : `${count(session.avgHr)} bpm`,
  ].filter((detail) => detail !== undefined)
  return (
    <li className="flex items-center gap-3 border-line py-3 not-first:border-t">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-inset text-ink-2">
        <Icon icon={sessionIcon(session.type)} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{sessionTitle(session)}</p>
        <p className="tabular mt-0.5 truncate text-[13px] text-ink-3">
          {weekday(session.day)} {shortDay(session.day)} · {plural(session.minutes, "min", "min")}
        </p>
      </div>
      {(km !== undefined || details.length > 0) && (
        <div className="tabular shrink-0 text-right">
          {km !== undefined && <p className="text-sm font-medium text-ink">{decimal(km)} km</p>}
          {details.length > 0 && <p className="mt-0.5 text-[13px] text-ink-3">{details.join(" · ")}</p>}
        </div>
      )}
    </li>
  )
}

/** The latest runs and workouts as a flat list; the rest open in place. */
export function RecentWorkouts({ sessions }: { sessions: readonly Session[] }) {
  const [showAll, setShowAll] = useState(false)
  if (sessions.length === 0) return null
  const shown = showAll ? sessions : sessions.slice(0, FIRST_SHOWN)
  const hidden = sessions.length - FIRST_SHOWN
  return (
    <Section title="Recent workouts" note={count(sessions.length)}>
      <ul>
        {shown.map((session) => (
          <WorkoutRow key={session.id} session={session} />
        ))}
      </ul>
      {hidden > 0 && (
        <Button variant="ghost" size="md" onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="-ml-3 mt-1 h-10">
          {showAll ? "Show fewer" : `Show all ${count(sessions.length)}`}
          <Icon icon={ChevronDown} size={14} className={cn("transition-transform duration-200 ease-out-quart", showAll && "rotate-180")} />
        </Button>
      )}
    </Section>
  )
}
