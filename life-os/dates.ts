// Every day in Personal OS is a YYYY-MM-DD string in the user's timezone. Arithmetic on those
// strings treats them as UTC midnights, which is exact for whole days.

export const DAY_MS = 86_400_000

/** Today, or the day of an instant, in `timezone`. Falls back to UTC for an unknown zone. */
export const dayIn = (timezone: string, at: Date = new Date()) => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(at)
  } catch {
    return at.toISOString().slice(0, 10)
  }
}

/** The day of an ISO-8601 instant in `timezone`, or undefined when it is not one. */
export const dayOfInstant = (value: unknown, timezone: string) => {
  if (typeof value !== "string") return undefined
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? undefined : dayIn(timezone, new Date(ms))
}

/** True for a timezone this runtime knows, such as Europe/Berlin. */
export const isTimezone = (timezone: string) => {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
export const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
export const mondayOf = (day: string) => addDays(day, -((new Date(Date.parse(day)).getUTCDay() + 6) % 7))
export const monthStartOf = (day: string) => `${day.slice(0, 7)}-01`
export const monthEndOf = (day: string) => addDays(monthStartOf(addDays(monthStartOf(day), 31)), -1)
export const monthName = (day: string) =>
  new Date(Date.parse(day)).toLocaleString("en-US", { month: "long", timeZone: "UTC" })

/**
 * The offset of `timezone` at an instant, as "+05:30". Task apps want a due day as midnight in
 * the user's zone, which needs the offset written out.
 */
export const offsetOf = (timezone: string, at: Date) => {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "longOffset" })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value
  const match = /GMT([+-]\d{2}):?(\d{2})?/.exec(name ?? "")
  return match ? `${match[1]}:${match[2] ?? "00"}` : "+00:00"
}
