import { Plus, Smartphone } from "lucide-react"
import { useState } from "react"
import type { Health as HealthData } from "../../../schema.ts"
import { PageHeader } from "@/app/shell.tsx"
import { SETTINGS_ID } from "@/app/sections.tsx"
import { Button, ButtonLink } from "@/components/ui/button.tsx"
import { EmptyState, ErrorState } from "@/components/ui/empty-state.tsx"
import { Skeleton } from "@/components/ui/layout.tsx"
import { Segmented } from "@/components/ui/segmented.tsx"
import { useHealth, useVitals } from "@/lib/data.tsx"
import { ago } from "@/lib/format.ts"
import { Icon } from "@/lib/icons.tsx"
import { hrefFor } from "@/lib/route.ts"
import { LogDialog } from "./health/log-dialog.tsx"
import { HealthStats, StatsSkeleton } from "./health/stats.tsx"
import { DistanceChart, SleepChart, StepsChart, TrainingChart, WeightChart } from "./health/time-charts.tsx"
import { buildTimeline, defaultRange, hasAnyRecord, type Range, rangeCaption, rangeOptions } from "./health/timeline.ts"
import { RecentWorkouts } from "./health/workouts.tsx"

const CHART_GRID = "mt-2.5 grid gap-3 lg:grid-cols-2"

function subtitleFor(health: HealthData) {
  return health.lastSent === undefined ? "No phone has sent data yet" : `Phone last sent data ${ago(health.lastSent)}`
}

/** Holds the page's shape while the year loads: the header, six tiles, the caption and four chart boxes. */
function HealthSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your health">
      <PageHeader
        title="Health"
        subtitle="Reading what the phone sent"
        actions={
          <>
            <Skeleton className="h-8 w-[132px]" />
            <Skeleton className="h-8 w-16" />
          </>
        }
      />
      <StatsSkeleton />
      <Skeleton className="mt-8 h-5 w-48" />
      <div className={CHART_GRID}>
        {["steps", "sleep", "training", "distance"].map((chart) => (
          <Skeleton key={chart} className="h-[266px] rounded-panel" />
        ))}
      </div>
    </div>
  )
}

/** Charts and workouts for one range. Holds no state, so a range switch only swaps the data under the same boxes. */
function HealthBody({ health, range, onRange, onLog }: { health: HealthData; range: Range; onRange: (range: Range) => void; onLog: () => void }) {
  if (!hasAnyRecord(health)) {
    return (
      <EmptyState
        icon={Smartphone}
        title="Your charts start with your phone"
        size="page"
        className="mt-8"
        action={
          <>
            <ButtonLink href={hrefFor(SETTINGS_ID)} variant="primary">
              Connect a phone
            </ButtonLink>
            <Button variant="outline" onClick={onLog}>
              <Icon icon={Plus} size={14} />
              Log by hand
            </Button>
          </>
        }
      >
        Link Health Connect or Apple Health in Settings to chart steps, sleep and workouts. Weight you log by hand shows as soon as it is saved.
      </EmptyState>
    )
  }
  const timeline = buildTimeline(health, range)
  const showYear = () => onRange("year")
  return (
    <>
      <p className="mt-8 text-[13px] text-ink-3">{rangeCaption(health, timeline)}</p>
      <div className={CHART_GRID}>
        <StepsChart timeline={timeline} onShowYear={showYear} />
        <SleepChart timeline={timeline} onShowYear={showYear} />
        <TrainingChart timeline={timeline} onShowYear={showYear} />
        <DistanceChart timeline={timeline} onShowYear={showYear} />
      </div>
      {/* The weight box keeps its own height; the workout list beside it runs as long as it needs. */}
      <div className="mt-3 grid items-start gap-x-10 gap-y-8 lg:grid-cols-2 lg:gap-x-3">
        <WeightChart timeline={timeline} allWeights={health.weights} onLog={onLog} />
        <div className="min-w-0 lg:pl-4">
          <RecentWorkouts sessions={health.sessions} />
        </div>
      </div>
    </>
  )
}

/** Steps, sleep, training and weight over time, and a place to log weight or sleep by hand. */
export function Health() {
  const { data: health, error } = useHealth()
  const vitals = useVitals()
  const [chosenRange, setChosenRange] = useState<Range>()
  const [logOpen, setLogOpen] = useState(false)

  if (health === undefined) {
    if (error === undefined) return <HealthSkeleton />
    return (
      <>
        <PageHeader title="Health" />
        <ErrorState what="your health data" message={error} onRetry={() => window.location.reload()} />
      </>
    )
  }

  // Until the user picks a range, the page opens on whichever one has enough to show.
  const range = chosenRange ?? defaultRange(health)
  const openLog = () => setLogOpen(true)

  return (
    <>
      <PageHeader
        title="Health"
        subtitle={subtitleFor(health)}
        actions={
          <>
            <Segmented options={rangeOptions} value={range} onChange={setChosenRange} label="Range" />
            {/* The 32px button matches the switch beside it; the pseudo-element takes taps out to 40px. */}
            <Button variant="primary" onClick={openLog} className="relative before:absolute before:-inset-y-1 before:inset-x-0">
              <Icon icon={Plus} size={15} />
              Log
            </Button>
          </>
        }
      />

      {vitals.data === undefined && vitals.error !== undefined ? (
        <ErrorState what="this week's totals" message={vitals.error} />
      ) : (
        <HealthStats week={vitals.data?.week} health={health} onLogWeight={openLog} />
      )}

      <HealthBody health={health} range={range} onRange={setChosenRange} onLog={openLog} />

      <LogDialog open={logOpen} onOpenChange={setLogOpen} today={health.today} />
    </>
  )
}
