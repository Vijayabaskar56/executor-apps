// The Health page's time axis. Every time chart on the page shares one: whole weeks from Monday
// to Sunday, one slot per day (or per week), with the stretches the phone sent nothing marked as
// holes. A missing value stays missing; it is never read as zero.

import type { Health, HealthDay, HealthWeek } from "../../../../schema.ts"
import { addDays, dayTime, shortDay } from "@/lib/format.ts"

export type Range = "quarter" | "year"

/** The range switch's two choices, shortest first. */
export const rangeOptions: readonly { value: Range; label: string }[] = [
  { value: "quarter", label: "3 months" },
  { value: "year", label: "Year" },
]

/** Weeks in the short range, this week included: about three months. */
const SHORT_RANGE_WEEKS = 13

/** Days in a row without anything from the phone before the stretch is marked as a hole, not a quiet spell. */
const HOLE_MIN_DAYS = 14

/** With fewer days of data than this in the last three months, the page opens on the year instead. */
const SHORT_RANGE_MIN_DAYS = 21

/** The Monday of the week a day falls in. */
export const mondayOf = (day: string) => addDays(day, -((new Date(dayTime(day)).getUTCDay() + 6) % 7))

/** A stretch of days the phone sent nothing, first and last day inclusive. */
export interface Hole {
  from: string
  to: string
}

export interface DaySlot {
  day: string
  /** What the phone sent that day; undefined when it sent nothing. */
  data: HealthDay | undefined
}

export interface WeekSlot {
  weekStart: string
  /** Training that week; undefined when the phone sent nothing all week, so the zeros it reports are not real. */
  week: HealthWeek | undefined
}

/** Where a hole sits on one chart's axis, as the first and last slot it covers. */
export interface Band {
  x1: string
  x2: string
  hole: Hole
}

export interface Timeline {
  range: Range
  /** The Monday the axis starts on. */
  start: string
  /** The Sunday of this week, where the axis ends. */
  end: string
  today: string
  days: DaySlot[]
  weeks: WeekSlot[]
  /** Holes that touch the axis, with their true first and last days. */
  holes: Hole[]
  dayBands: Band[]
  weekBands: Band[]
  /** The 1st of each month on the axis, for the daily charts' ticks. */
  dayTicks: string[]
  /** The week holding the 1st of each month, for the weekly charts' ticks. */
  weekTicks: string[]
  /** Hand-logged and phone weights from the start of the axis to today. */
  weights: Health["weights"]
}

/** Every day the phone sent something: a day's totals or a workout. Hand-logged weights do not count. */
function phoneDays(health: Health) {
  return [...new Set([...health.days.map((day) => day.day), ...health.sessions.map((session) => session.day)])].sort()
}

/** The stretches of at least HOLE_MIN_DAYS with nothing from the phone, between its first send and today. */
export function findHoles(health: Health): Hole[] {
  const sent = phoneDays(health)
  const holes: Hole[] = []
  sent.forEach((day, index) => {
    const next = sent[index + 1] ?? addDays(health.today, 1)
    const from = addDays(day, 1)
    const to = addDays(next, -1)
    if (dayTime(to) - dayTime(from) >= (HOLE_MIN_DAYS - 1) * 86_400_000) holes.push({ from, to })
  })
  return holes
}

/** The first day anything was recorded, by the phone or by hand. */
function firstRecord(health: Health) {
  const firsts = [health.days[0]?.day, health.sessions.at(-1)?.day, health.weights[0]?.day].filter((day) => day !== undefined)
  return firsts.sort()[0]
}

const rangeStart = (health: Health, range: Range) =>
  range === "year" ? mondayOf(health.from) : addDays(mondayOf(health.today), -7 * (SHORT_RANGE_WEEKS - 1))

/** Whether anything at all has been recorded, so the charts have something to show. */
export const hasAnyRecord = (health: Health) => firstRecord(health) !== undefined

/** The range the page opens on: three months, unless they hold too little to be worth a chart. */
export function defaultRange(health: Health): Range {
  const start = rangeStart(health, "quarter")
  const daysWithData = health.days.filter((day) => day.day >= start).length
  return daysWithData >= SHORT_RANGE_MIN_DAYS ? "quarter" : "year"
}

const later = (a: string, b: string) => (a > b ? a : b)
const earlier = (a: string, b: string) => (a < b ? a : b)

/** Cuts a range from the year. The year starts at the first week with a record, not at an empty year-ago Monday. */
export function buildTimeline(health: Health, range: Range): Timeline {
  const first = firstRecord(health)
  const start = first === undefined ? rangeStart(health, range) : later(rangeStart(health, range), mondayOf(first))
  const end = addDays(mondayOf(health.today), 6)
  const sent = new Set(phoneDays(health))
  const byDay = new Map(health.days.map((day) => [day.day, day]))
  const byWeek = new Map(health.weeks.map((week) => [week.weekStart, week]))

  const days: DaySlot[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) days.push({ day, data: byDay.get(day) })

  const weeks: WeekSlot[] = []
  for (let weekStart = start; weekStart <= end; weekStart = addDays(weekStart, 7)) {
    const sentThatWeek = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)).some((day) => sent.has(day))
    weeks.push({ weekStart, week: sentThatWeek ? byWeek.get(weekStart) : undefined })
  }

  const holes = findHoles(health).filter((hole) => hole.to >= start && hole.from <= health.today)
  const dayBands = holes.map((hole) => ({ x1: later(hole.from, start), x2: earlier(hole.to, end), hole }))
  // A week joins the band only when the whole of it, up to today, fell inside the hole.
  const weekBands = holes.flatMap((hole) => {
    const inside = weeks.filter((slot) => slot.weekStart >= hole.from && earlier(addDays(slot.weekStart, 6), health.today) <= hole.to)
    const firstWeek = inside[0]
    const lastWeek = inside.at(-1)
    return firstWeek === undefined || lastWeek === undefined ? [] : [{ x1: firstWeek.weekStart, x2: lastWeek.weekStart, hole }]
  })

  return {
    range,
    start,
    end,
    today: health.today,
    days,
    weeks,
    holes,
    dayBands,
    weekBands,
    dayTicks: days.filter((slot) => slot.day.endsWith("-01")).map((slot) => slot.day),
    weekTicks: weeks.filter((slot) => monthStartIn(slot.weekStart) !== undefined).map((slot) => slot.weekStart),
    weights: health.weights.filter((weight) => weight.day >= start && weight.day <= health.today),
  }
}

/** One line above the charts saying what span they cover, and why the year may start late. */
export function rangeCaption(health: Health, timeline: Timeline) {
  if (timeline.range === "quarter") return `Last 3 months, from ${shortDay(timeline.start)}`
  if (timeline.start > rangeStart(health, "year")) return `Since ${shortDay(timeline.start)}, the first week with any data`
  return `The last year, from ${shortDay(timeline.start)}`
}

/** The 1st of a month that falls in the week starting on this Monday, if one does. */
export function monthStartIn(weekStart: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)).find((day) => day.endsWith("-01"))
}

/** Days up to today that have a value, for a range's headline figure. */
export function valuesUpToToday(timeline: Timeline, pick: (day: HealthDay) => number | undefined) {
  return timeline.days.flatMap((slot) => {
    const value = slot.data === undefined || slot.day > timeline.today ? undefined : pick(slot.data)
    return value === undefined ? [] : [value]
  })
}

/** Splits weights into runs that no hole separates, so a line joins points within a run and never across a hole. */
export function weightRuns(weights: Health["weights"], holes: readonly Hole[]) {
  const runs: Health["weights"][number][][] = []
  weights.forEach((weight, index) => {
    const before = weights[index - 1]
    const split = before === undefined || holes.some((hole) => hole.from > before.day && hole.to < weight.day)
    if (split) runs.push([weight])
    else runs.at(-1)?.push(weight)
  })
  return runs
}

/** The mean of the values, or undefined when there are none, so an empty range never reads as zero. */
export const average = (values: readonly number[]) => (values.length === 0 ? undefined : values.reduce((sum, value) => sum + value, 0) / values.length)
