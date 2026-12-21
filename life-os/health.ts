// Health data from two phone apps, stored as normalised records and summarised per day.
// - Android: HC Webhook (https://github.com/mcnaveen/health-connect-webhook, docs/webhook.md)
//   POSTs one JSON object with `timestamp`, `app_version`, `timezone`, one array per data type
//   and `deleted`. Its Test button sends made-up records flagged `"test": true`.
// - iPhone: Health Auto Export's REST API automation, JSON Export Version 2: `metrics` and
//   `workouts` arrays, usually wrapped in `data`.
// Both are normalised to the same record shapes, so the summaries never ask where data came from.
import type { MutationContext, QueryContext } from "apps"
import { addDays, dayOfInstant, mondayOf, monthStartOf } from "./dates.ts"
import { streaks } from "./habit-counts.ts"
import type { Health, HealthDay, HealthWeek, Period, Session, Vitals } from "./schema.ts"

type WriteSql = MutationContext["sql"]
type ReadSql = QueryContext["sql"]
export type Json = Record<string, unknown>
export type HealthSource = "health_connect" | "apple_health"
export type Ingested = { records: number; deleted: number; types: string[]; test: boolean }
export type BodyEntry = { day: string; weightKg?: number; sleepHours?: number; restingHr?: number; note?: string }

/** Constant-time comparison of the shared secret a phone sends. */
export const sameSecret = (given: string, expected: string): boolean => {
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

// ---- Normalised records ----

type ExerciseType = "running" | "strength" | "walking" | "cycling" | "swimming" | "yoga" | "hiking" | "hiit" | "other"

type Exercise = {
  type: ExerciseType
  name?: string
  minutes: number
  km?: number
  avgHr?: number
  start: string
  end?: string
  origin?: string
}

/** One record to store: `data` is the shape health.ts documents for its type. */
type NormalRecord = { id: string; type: string; time: string; day: string; data: Json }

const TEST_TYPES = JSON.stringify(["test"])
const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
/** Two sessions of one type starting this close together are the same workout seen twice. */
const SAME_WORKOUT_MS = 10 * MINUTE_MS
/** Sleep segments further apart than this belong to different nights (or a nap). */
const NIGHT_GAP_MS = 3 * HOUR_MS
const MAX_SESSIONS = 30

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined)
const finite = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined)
const objects = (value: unknown) => (Array.isArray(value) ? value.filter(isObject) : [])
const roundTo = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals

/** A session's length from its duration in seconds, else from its start and end. */
const minutesOf = (seconds: number | undefined, start: string | undefined, end: string | undefined) => {
  if (seconds !== undefined) return seconds / 60
  if (!start || !end) return undefined
  return (Date.parse(end) - Date.parse(start)) / MINUTE_MS
}

// Health Auto Export writes "2024-02-06 14:30:00 -0800", which Date.parse does not accept everywhere.
const SPACED_DATE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)\s*(Z|[+-]\d{2}:?\d{2})?$/i

/** An ISO-8601 instant (UTC) for an ISO or Health Auto Export time, or undefined. A time without an offset is read as UTC. */
const instantOf = (value: unknown) => {
  if (typeof value !== "string") return undefined
  const spaced = SPACED_DATE.exec(value.trim())
  const offset = spaced?.[3] ? spaced[3].replace(/^([+-]\d{2})(\d{2})$/, "$1:$2") : "Z"
  const ms = Date.parse(spaced ? `${spaced[1]}T${spaced[2]}${offset}` : value)
  // Normalised so one instant written with different offsets keeps one id.
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString()
}

/** Health Connect ExerciseSessionRecord.EXERCISE_TYPE_* codes; HC Webhook sends the code as a string. */
const HC_EXERCISE: Record<string, string> = {
  "0": "Other workout", "2": "Badminton", "4": "Baseball", "5": "Basketball", "8": "Biking",
  "9": "Stationary biking", "10": "Boot camp", "11": "Boxing", "13": "Calisthenics", "14": "Cricket",
  "16": "Dancing", "25": "Elliptical", "26": "Exercise class", "27": "Fencing", "28": "American football",
  "29": "Australian football", "31": "Frisbee", "32": "Golf", "33": "Guided breathing", "34": "Gymnastics",
  "35": "Handball", "36": "High intensity interval training", "37": "Hiking", "38": "Ice hockey",
  "39": "Ice skating", "44": "Martial arts", "46": "Paddling", "47": "Paragliding", "48": "Pilates",
  "50": "Racquetball", "51": "Rock climbing", "52": "Roller hockey", "53": "Rowing", "54": "Rowing machine",
  "55": "Rugby", "56": "Running", "57": "Treadmill running", "58": "Sailing", "59": "Scuba diving",
  "60": "Skating", "61": "Skiing", "62": "Snowboarding", "63": "Snowshoeing", "64": "Soccer", "65": "Softball",
  "66": "Squash", "68": "Stair climbing", "69": "Stair climbing machine", "70": "Strength training",
  "71": "Stretching", "72": "Surfing", "73": "Open water swimming", "74": "Pool swimming", "75": "Table tennis",
  "76": "Tennis", "78": "Volleyball", "79": "Walking", "80": "Water polo", "81": "Weightlifting",
  "82": "Wheelchair", "83": "Yoga",
}

/** Name patterns, checked in order, for Health Connect labels and Apple workout names alike. */
const EXERCISE_PATTERNS: [RegExp, ExerciseType][] = [
  [/\bhiit\b|high intensity/i, "hiit"],
  [/\brun/i, "running"],
  [/strength|weight|calisthenics|functional/i, "strength"],
  [/\bhik/i, "hiking"],
  [/\bwalk/i, "walking"],
  [/cycl|\bbik/i, "cycling"],
  [/swim/i, "swimming"],
  [/yoga/i, "yoga"],
]

const exerciseTypeOf = (name: string): ExerciseType =>
  EXERCISE_PATTERNS.find(([pattern]) => pattern.test(name))?.[1] ?? "other"

// Unit names as each app writes them, lowercased; a point in any other unit is skipped.
const KM_PER: Record<string, number> = { km: 1, mi: 1.609344, m: 0.001, yd: 0.0009144, ft: 0.0003048 }
const KCAL_PER: Record<string, number> = { kcal: 1, cal: 1, kj: 1 / 4.184 }
const KG_PER: Record<string, number> = { kg: 1, lb: 0.45359237, lbs: 0.45359237, g: 0.001, st: 6.35029318 }

const convert = (qty: unknown, units: unknown, table: Record<string, number>) => {
  const value = finite(qty)
  const factor = typeof units === "string" ? table[units.trim().toLowerCase()] : undefined
  return value === undefined || factor === undefined ? undefined : value * factor
}

// ---- Storing ----

/**
 * A received_at for a new delivery that no earlier one of the source has; `health_delivery` is
 * keyed on it, so two deliveries in the same millisecond would otherwise replace each other.
 */
const deliveryTime = (sql: WriteSql, source: HealthSource) => {
  const last = sql
    .exec<{ at: number | null }>("SELECT max(received_at) AS at FROM health_delivery WHERE source = ?", source)
    .one().at
  return Math.max(Date.now(), (last ?? 0) + 1)
}

const logDelivery = (sql: WriteSql, source: HealthSource, at: number, records: number, deleted: number, types: string) =>
  sql.exec(
    "INSERT INTO health_delivery (source, received_at, records, deleted, types) VALUES (?, ?, ?, ?, ?)",
    source,
    at,
    records,
    deleted,
    types,
  )

/** Upsert records and log the delivery in one transaction. */
const store = (sql: WriteSql, source: HealthSource, records: NormalRecord[], deletedIds: string[]): Ingested => {
  const types = [...new Set(records.map((record) => record.type))]
  let deleted = 0
  sql.transaction(() => {
    const now = deliveryTime(sql, source)
    for (const record of records)
      sql.exec(
        `INSERT INTO health_record (id, source, type, time, day, data, deleted, received_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)
         ON CONFLICT (id) DO UPDATE SET source = excluded.source, type = excluded.type, time = excluded.time,
           day = excluded.day, data = excluded.data, deleted = 0, received_at = excluded.received_at`,
        record.id,
        source,
        record.type,
        record.time,
        record.day,
        JSON.stringify(record.data),
        now,
      )
    for (const id of deletedIds) {
      const update = sql.exec("UPDATE health_record SET deleted = 1, received_at = ? WHERE id = ? AND source = ?", now, id, source)
      if (update.rowsWritten > 0) deleted++
    }
    logDelivery(sql, source, now, records.length, deleted, JSON.stringify(types))
  })
  return { records: records.length, deleted, types, test: false }
}

// ---- Health Connect ----

/** A Health Connect record of `type` as a normalised record, or undefined when it is not usable. */
const fromHealthConnect = (type: string, record: Json, timezone: string): NormalRecord | undefined => {
  const metadata = isObject(record.metadata) ? record.metadata : {}
  const start = instantOf(record.start_time) ?? instantOf(record.time)
  const make = (normal: string, time: string | undefined, data: Json) => {
    const day = dayOfInstant(time, timezone)
    if (!time || !day) return undefined
    return { id: text(metadata.id) ?? `${normal}@${time}`, type: normal, time, day, data }
  }
  const amount = (value: number | undefined, data: (value: number) => Json) =>
    value === undefined ? undefined : make(type, start, data(value))

  switch (type) {
    case "steps":
      return amount(finite(record.count), (count) => ({ count }))
    case "distance":
      return amount(finite(record.meters), (meters) => ({ km: meters / 1000 }))
    case "active_calories":
      return amount(finite(record.calories), (kcal) => ({ kcal }))
    case "resting_heart_rate":
      return amount(finite(record.bpm), (bpm) => ({ bpm }))
    case "weight":
      return amount(finite(record.kilograms), (kg) => ({ kg }))
    case "sleep": {
      // Filed under the day it ended. HC Webhook sends no start, so it is worked out from the length.
      const end = instantOf(record.session_end_time)
      const seconds = finite(record.duration_seconds)
      if (!end || seconds === undefined) return undefined
      const sleepStart = new Date(Date.parse(end) - seconds * 1000).toISOString()
      return make("sleep", end, { hours: seconds / 3600, start: sleepStart, end })
    }
    case "exercise": {
      const end = instantOf(record.end_time)
      const seconds = finite(record.duration_seconds)
      const minutes = minutesOf(seconds, start, end)
      if (!start || minutes === undefined) return undefined
      const code = String(record.type ?? "")
      const label = HC_EXERCISE[code] ?? (code && !/^\d+$/.test(code) ? code : undefined)
      const meters = finite(record.distance_meters)
      const exercise: Exercise = {
        type: label ? exerciseTypeOf(label) : "other",
        name: text(record.title) ?? label,
        minutes,
        km: meters === undefined ? undefined : meters / 1000,
        avgHr: finite(record.avg_heart_rate_bpm),
        start,
        end,
        origin: text(metadata.data_origin),
      }
      return make("exercise", start, exercise)
    }
    default:
      return undefined
  }
}

/**
 * Store one HC Webhook delivery. The Test button's delivery logs only the delivery, so a test
 * shows up in `lastTest` without faking any data.
 */
export const ingestHealthConnect = (sql: WriteSql, payload: Json, timezone: string): Ingested => {
  if (payload.test === true) {
    sql.transaction(() => logDelivery(sql, "health_connect", deliveryTime(sql, "health_connect"), 0, 0, TEST_TYPES))
    return { records: 0, deleted: 0, types: ["test"], test: true }
  }
  const records = Object.entries(payload).flatMap(([type, value]) =>
    objects(value).flatMap((record) => fromHealthConnect(type, record, timezone) ?? []),
  )
  const deletedIds = objects(payload.deleted).flatMap((item) => text(item.id) ?? [])
  return store(sql, "health_connect", records, deletedIds)
}

// ---- Apple Health (Health Auto Export) ----

/**
 * Ids for Apple records that carry none. Prefixed so a reading at the same instant as one from
 * Health Connect does not replace it.
 */
const appleId = (key: string) => `apple:${key}`

const ifNumber = (value: number | undefined, data: (value: number) => Json) => (value === undefined ? undefined : data(value))

/** Metric names and how each point becomes a record. */
const APPLE_METRICS: Record<string, { type: string; data: (point: Json, units: unknown) => Json | undefined }> = {
  step_count: { type: "steps", data: (point) => ifNumber(finite(point.qty), (count) => ({ count })) },
  walking_running_distance: { type: "distance", data: (point, units) => ifNumber(convert(point.qty, units, KM_PER), (km) => ({ km })) },
  active_energy: { type: "active_calories", data: (point, units) => ifNumber(convert(point.qty, units, KCAL_PER), (kcal) => ({ kcal })) },
  resting_heart_rate: { type: "resting_heart_rate", data: (point) => ifNumber(finite(point.qty), (bpm) => ({ bpm })) },
  weight_body_mass: { type: "weight", data: (point, units) => ifNumber(convert(point.qty, units, KG_PER), (kg) => ({ kg })) },
  body_mass: { type: "weight", data: (point, units) => ifNumber(convert(point.qty, units, KG_PER), (kg) => ({ kg })) },
}

/** Sleep stages that count as asleep; Awake and In Bed do not. */
const ASLEEP_STAGES = new Set(["asleep", "core", "rem", "deep", "unspecified", "asleepcore", "asleeprem", "asleepdeep", "asleepunspecified"])

type Night = { start: string; end: string; hours: number }

/**
 * One sleep record per day a night ended, from summarised entries or raw stage segments. Segments
 * are grouped into nights first, so a segment that ends before midnight still counts for the
 * morning the night ended.
 */
const appleSleep = (points: Json[], timezone: string): NormalRecord[] => {
  const byDay = new Map<string, Night>()
  const summarised = new Set<string>()
  const segments: Night[] = []
  for (const point of points) {
    if (typeof point.value === "string") {
      const start = instantOf(point.startDate) ?? instantOf(point.start)
      const end = instantOf(point.endDate) ?? instantOf(point.end)
      const stage = point.value.replace(/\s+/g, "").toLowerCase()
      if (!start || !end || !ASLEEP_STAGES.has(stage)) continue
      segments.push({ start, end, hours: finite(point.qty) ?? (Date.parse(end) - Date.parse(start)) / HOUR_MS })
      continue
    }
    const stages = [point.asleep, point.core, point.deep, point.rem].flatMap((value) => finite(value) ?? [])
    const hours = finite(point.totalSleep) ?? (stages.length ? stages.reduce((sum, value) => sum + value, 0) : undefined)
    const end = instantOf(point.sleepEnd) ?? instantOf(point.date)
    const day = dayOfInstant(end, timezone)
    // An in-bed-only night summarises to 0 h; raw segments would store nothing for it either.
    if (hours === undefined || hours <= 0 || !end || !day) continue
    const start = instantOf(point.sleepStart) ?? new Date(Date.parse(end) - hours * HOUR_MS).toISOString()
    const night = byDay.get(day)
    byDay.set(day, night ? merge(night, { start, end, hours }) : { start, end, hours })
    summarised.add(day)
  }

  const nights: Night[] = []
  for (const segment of segments.sort((a, b) => a.start.localeCompare(b.start))) {
    const last = nights.at(-1)
    if (last && Date.parse(segment.start) - Date.parse(last.end) <= NIGHT_GAP_MS) nights[nights.length - 1] = merge(last, segment)
    else nights.push(segment)
  }
  for (const night of nights) {
    const day = dayOfInstant(night.end, timezone)
    // A day the app summarised already has its total; its raw segments would count it twice.
    if (!day || summarised.has(day)) continue
    const known = byDay.get(day)
    byDay.set(day, known ? merge(known, night) : night)
  }
  // Keyed by day so a re-sent night, summarised or not, replaces the one stored.
  return [...byDay].map(([day, night]) => ({ id: appleId(`sleep@${day}`), type: "sleep", time: night.end, day, data: night }))
}

const merge = (a: Night, b: Night): Night => ({
  start: a.start < b.start ? a.start : b.start,
  end: a.end > b.end ? a.end : b.end,
  hours: a.hours + b.hours,
})

const appleWorkout = (workout: Json, timezone: string): NormalRecord | undefined => {
  const start = instantOf(workout.start)
  const end = instantOf(workout.end)
  const seconds = finite(workout.duration)
  const minutes = minutesOf(seconds, start, end)
  const day = dayOfInstant(start, timezone)
  if (!start || !day || minutes === undefined) return undefined
  const quantity = (value: unknown) => (isObject(value) ? value : {})
  const name = text(workout.name)
  const heartRate = quantity(workout.heartRate)
  const exercise: Exercise = {
    type: name ? exerciseTypeOf(name) : "other",
    name,
    minutes,
    km: convert(quantity(workout.distance).qty, quantity(workout.distance).units, KM_PER),
    avgHr: finite(quantity(workout.avgHeartRate).qty) ?? finite(quantity(heartRate.avg).qty),
    start,
    end,
  }
  return { id: text(workout.id) ?? appleId(`exercise@${start}`), type: "exercise", time: start, day, data: exercise }
}

/** Store one Health Auto Export delivery. It has no test flag, so every delivery counts as data. */
export const ingestAppleHealth = (sql: WriteSql, payload: Json, timezone: string): Ingested => {
  const root = isObject(payload.data) ? payload.data : payload
  const records: NormalRecord[] = []
  for (const metric of objects(root.metrics)) {
    const name = text(metric.name)
    const points = objects(metric.data)
    if (name === "sleep_analysis") {
      records.push(...appleSleep(points, timezone))
      continue
    }
    const known = name === undefined ? undefined : APPLE_METRICS[name]
    if (!known) continue
    for (const point of points) {
      const time = instantOf(point.date)
      const day = dayOfInstant(time, timezone)
      const data = known.data(point, metric.units)
      if (!time || !day || !data) continue
      records.push({ id: appleId(`${known.type}@${time}`), type: known.type, time, day, data })
    }
  }
  for (const workout of objects(root.workouts)) {
    const record = appleWorkout(workout, timezone)
    if (record) records.push(record)
  }
  return store(sql, "apple_health", records, [])
}

// ---- Hand log and deliveries ----

/** Upsert a day's hand-logged measurements; a field left out keeps what the day has. */
export const saveBody = (sql: WriteSql, entry: BodyEntry): void => {
  sql.exec(
    `INSERT INTO body_log (day, weight_kg, sleep_hours, resting_hr, note, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET
       weight_kg = coalesce(excluded.weight_kg, weight_kg),
       sleep_hours = coalesce(excluded.sleep_hours, sleep_hours),
       resting_hr = coalesce(excluded.resting_hr, resting_hr),
       note = coalesce(excluded.note, note),
       updated_at = excluded.updated_at`,
    entry.day,
    entry.weightKg ?? null,
    entry.sleepHours ?? null,
    entry.restingHr ?? null,
    entry.note ?? null,
    Date.now(),
  )
}

const latestDelivery = (sql: ReadSql, where: string, ...bindings: string[]) => {
  const at = sql.exec<{ at: number | null }>(`SELECT max(received_at) AS at FROM health_delivery WHERE ${where}`, ...bindings).one().at
  return at === null ? undefined : new Date(at).toISOString()
}

/** When a phone last sent data, and when its test delivery last arrived. */
export const lastSent = (sql: ReadSql, source: HealthSource): { lastSent?: string; lastTest?: string } => ({
  lastSent: latestDelivery(sql, "source = ? AND types <> ?", source, TEST_TYPES),
  lastTest: latestDelivery(sql, "source = ? AND types = ?", source, TEST_TYPES),
})

const anyLastSent = (sql: ReadSql) => latestDelivery(sql, "types <> ?", TEST_TYPES)

// ---- Summaries ----

type DayRow = {
  day: string
  steps: number | null
  km: number | null
  kcal: number | null
  sleep: number | null
  resting_hr: number | null
  weight: number | null
}
type BodyRow = { day: string; weight_kg: number | null; sleep_hours: number | null; resting_hr: number | null }
type Totals = { day: string; steps?: number; km?: number; kcal?: number; sleep?: number; restingHr?: number; weight?: number }
type Workout = Exercise & { id: string; day: string; source: string }

const average = (values: number[]) => (values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length)
const present = <T>(value: T | null) => (value === null ? undefined : value)

/** Per-day totals from `from` to `to`, oldest first, with the hand log's values winning for its days. */
const dailyTotals = (sql: ReadSql, from: string, to: string): Totals[] => {
  const rows = sql
    .exec<DayRow>(
      `SELECT day,
         sum(CASE WHEN type = 'steps' THEN json_extract(data, '$.count') END) AS steps,
         sum(CASE WHEN type = 'distance' THEN json_extract(data, '$.km') END) AS km,
         sum(CASE WHEN type = 'active_calories' THEN json_extract(data, '$.kcal') END) AS kcal,
         sum(CASE WHEN type = 'sleep' THEN json_extract(data, '$.hours') END) AS sleep,
         avg(CASE WHEN type = 'resting_heart_rate' THEN json_extract(data, '$.bpm') END) AS resting_hr,
         (SELECT json_extract(w.data, '$.kg') FROM health_record w
            WHERE w.type = 'weight' AND w.deleted = 0 AND w.day = r.day ORDER BY w.time DESC LIMIT 1) AS weight
       FROM health_record r
       WHERE deleted = 0 AND day BETWEEN ? AND ?
       GROUP BY day`,
      from,
      to,
    )
    .toArray()
  const byDay = new Map<string, Totals>(
    rows.map((row) => [
      row.day,
      {
        day: row.day,
        steps: present(row.steps),
        km: present(row.km),
        kcal: present(row.kcal),
        sleep: present(row.sleep),
        restingHr: present(row.resting_hr),
        weight: present(row.weight),
      },
    ]),
  )
  const logged = sql
    .exec<BodyRow>("SELECT day, weight_kg, sleep_hours, resting_hr FROM body_log WHERE day BETWEEN ? AND ?", from, to)
    .toArray()
  for (const entry of logged) {
    const totals = byDay.get(entry.day) ?? { day: entry.day }
    byDay.set(entry.day, {
      ...totals,
      weight: entry.weight_kg ?? totals.weight,
      sleep: entry.sleep_hours ?? totals.sleep,
      restingHr: entry.resting_hr ?? totals.restingHr,
    })
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day))
}

const isExercise = (value: unknown): value is Exercise =>
  isObject(value) && typeof value.type === "string" && typeof value.minutes === "number" && typeof value.start === "string"

/**
 * Workouts from `from` to `to`, newest first. When both phones, or two apps on one phone, record
 * the same session (same type, starts within 10 minutes), the copy with a distance is kept.
 */
const workoutsIn = (sql: ReadSql, from: string, to: string): Workout[] => {
  const all = sql
    .exec<{ id: string; day: string; source: string; data: string }>(
      "SELECT id, day, source, data FROM health_record WHERE type = 'exercise' AND deleted = 0 AND day BETWEEN ? AND ?",
      from,
      to,
    )
    .toArray()
    .flatMap((row) => {
      const exercise: unknown = JSON.parse(row.data)
      return isExercise(exercise) ? [{ ...exercise, id: row.id, day: row.day, source: row.source }] : []
    })
    .sort((a, b) => Number(b.km !== undefined) - Number(a.km !== undefined) || a.id.localeCompare(b.id))
  const kept: Workout[] = []
  for (const workout of all) {
    const start = Date.parse(workout.start)
    const seen = kept.some((other) => other.type === workout.type && Math.abs(Date.parse(other.start) - start) <= SAME_WORKOUT_MS)
    if (!seen) kept.push(workout)
  }
  return kept.sort((a, b) => b.start.localeCompare(a.start))
}

const valuesOf = (days: Totals[], pick: (day: Totals) => number | undefined) => days.flatMap((day) => pick(day) ?? [])
const stepsAverage = (days: Totals[]) => {
  const steps = average(valuesOf(days, (day) => day.steps))
  return steps === undefined ? undefined : Math.round(steps)
}
const sleepAverage = (days: Totals[]) => {
  const sleep = average(valuesOf(days, (day) => day.sleep))
  return sleep === undefined ? undefined : roundTo(sleep, 1)
}
const runsOf = (workouts: Workout[]) => workouts.filter((workout) => workout.type === "running")
const kmOf = (workouts: Workout[]) => roundTo(workouts.reduce((sum, workout) => sum + (workout.km ?? 0), 0), 2)

const periodOf = (days: Totals[], workouts: Workout[]): Period => ({
  runs: runsOf(workouts).length,
  runKm: kmOf(runsOf(workouts)),
  strengthSessions: workouts.filter((workout) => workout.type === "strength").length,
  workouts: workouts.filter((workout) => workout.type !== "walking").length,
  stepsAvg: stepsAverage(days),
  sleepAvg: sleepAverage(days),
})

/** The latest weight up to `today`, phone or hand log; the hand log wins a tie on the day. */
const latestWeight = (sql: ReadSql, today: string) => {
  const phone = sql
    .exec<{ day: string; kg: number | null }>(
      `SELECT day, json_extract(data, '$.kg') AS kg FROM health_record
       WHERE type = 'weight' AND deleted = 0 AND day <= ? ORDER BY day DESC, time DESC LIMIT 1`,
      today,
    )
    .toArray()[0]
  const logged = sql
    .exec<{ day: string; kg: number }>(
      "SELECT day, weight_kg AS kg FROM body_log WHERE weight_kg IS NOT NULL AND day <= ? ORDER BY day DESC LIMIT 1",
      today,
    )
    .toArray()[0]
  const latest = logged && (!phone || logged.day >= phone.day) ? logged : phone
  return latest?.kg == null ? undefined : { kg: roundTo(latest.kg, 1), day: latest.day }
}

/** This week and month at a glance, for Home. */
export const buildVitals = (sql: ReadSql, today: string): Vitals => {
  const weekStart = mondayOf(today)
  const monthStart = monthStartOf(today)
  const from = weekStart < monthStart ? weekStart : monthStart
  const days = dailyTotals(sql, from, today)
  const workouts = workoutsIn(sql, from, today)
  const since = <T extends { day: string }>(rows: T[], start: string) => rows.filter((row) => row.day >= start)
  const thisWeek = since(days, weekStart)
  const weight = latestWeight(sql, today)
  return {
    today,
    week: periodOf(thisWeek, since(workouts, weekStart)),
    month: periodOf(since(days, monthStart), since(workouts, monthStart)),
    stepsByDay: thisWeek.flatMap((day) => (day.steps === undefined ? [] : [{ day: day.day, steps: Math.round(day.steps) }])),
    sleepByDay: thisWeek.flatMap((day) => (day.sleep === undefined ? [] : [{ day: day.day, hours: roundTo(day.sleep, 1) }])),
    weightKg: weight?.kg,
    weightDay: weight?.day,
    lastSent: anyLastSent(sql),
  }
}

const healthDayOf = (totals: Totals): HealthDay => ({
  day: totals.day,
  steps: totals.steps === undefined ? undefined : Math.round(totals.steps),
  sleepHours: totals.sleep === undefined ? undefined : roundTo(totals.sleep, 1),
  distanceKm: totals.km === undefined ? undefined : roundTo(totals.km, 2),
  activeKcal: totals.kcal === undefined ? undefined : Math.round(totals.kcal),
  restingHr: totals.restingHr === undefined ? undefined : Math.round(totals.restingHr),
})

const sessionOf = (workout: Workout): Session => {
  // A distance that rounds to 0.00 km is noise, and its pace would be meaningless.
  const km = workout.km === undefined ? undefined : roundTo(workout.km, 2)
  const hasDistance = km !== undefined && km > 0
  return {
    id: workout.id,
    day: workout.day,
    type: workout.type,
    name: workout.name,
    minutes: Math.round(workout.minutes),
    km: hasDistance ? km : undefined,
    paceMinPerKm: hasDistance && workout.km ? roundTo(workout.minutes / workout.km, 2) : undefined,
    avgHr: workout.avgHr === undefined ? undefined : Math.round(workout.avgHr),
    source: workout.source,
  }
}

/** The Health page: from the Monday on or before `days - 1` days ago, through today. */
export const buildHealth = (sql: ReadSql, today: string, days: number): Health => {
  const from = mondayOf(addDays(today, -(days - 1)))
  const totals = dailyTotals(sql, from, today)
  const workouts = workoutsIn(sql, from, today)

  const weeks: HealthWeek[] = []
  for (let weekStart = from; weekStart <= today; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 6)
    const inWeek = <T extends { day: string }>(row: T) => row.day >= weekStart && row.day <= weekEnd
    const weekDays = totals.filter(inWeek)
    const runs = runsOf(workouts.filter(inWeek))
    weeks.push({
      weekStart,
      runs: runs.length,
      runKm: kmOf(runs),
      strengthSessions: workouts.filter((workout) => inWeek(workout) && workout.type === "strength").length,
      stepsAvg: stepsAverage(weekDays),
      sleepAvg: sleepAverage(weekDays),
    })
  }

  const healthDays = totals
    .map(healthDayOf)
    .filter((day) => [day.steps, day.sleepHours, day.distanceKm, day.activeKcal, day.restingHr].some((value) => value !== undefined))

  return {
    today,
    from,
    days: healthDays,
    weeks,
    sessions: workouts
      .filter((workout) => workout.type !== "walking")
      .slice(0, MAX_SESSIONS)
      .map(sessionOf),
    weights: totals.flatMap((day) => (day.weight === undefined ? [] : [{ day: day.day, kg: roundTo(day.weight, 1) }])),
    runStreakWeeks: streaks(weeks.map((week) => week.runs > 0)).current,
    lastSent: anyLastSent(sql),
  }
}
