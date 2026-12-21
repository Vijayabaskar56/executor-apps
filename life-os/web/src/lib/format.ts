// Every day the server sends is a plain "YYYY-MM-DD" already counted in the user's chosen
// timezone. These helpers read them as UTC so the browser's own time zone never shifts a day.
// Words and numbers follow the browser's language (`undefined` locale).

const DAY_MS = 86_400_000

const asDate = (day: string) => new Date(`${day}T00:00:00Z`)

const dateFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" })

const weekdayShort = dateFormat({ weekday: "short" })
const weekdayLong = dateFormat({ weekday: "long" })
const dayMonth = dateFormat({ day: "numeric", month: "short" })
const dayMonthLong = dateFormat({ day: "numeric", month: "long" })
const monthShort = dateFormat({ month: "short" })

const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const oneDecimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

export const daysBetween = (from: string, to: string) => Math.round((asDate(to).getTime() - asDate(from).getTime()) / DAY_MS)

export const addDays = (day: string, count: number) => new Date(asDate(day).getTime() + count * DAY_MS).toISOString().slice(0, 10)

/** Milliseconds since 1970 for a day, for a chart's time axis. */
export const dayTime = (day: string) => asDate(day).getTime()

/** "Thu" */
export const weekday = (day: string) => weekdayShort.format(asDate(day))

/** "Thursday" */
export const weekdayName = (day: string) => weekdayLong.format(asDate(day))

/** "10 Dec" */
export const shortDay = (day: string) => dayMonth.format(asDate(day))

/** "10 December" */
export const longDay = (day: string) => dayMonthLong.format(asDate(day))

/** "Dec" for a day or a "YYYY-MM" month. */
export const shortMonth = (dayOrMonth: string) => monthShort.format(asDate(dayOrMonth.length === 7 ? `${dayOrMonth}-01` : dayOrMonth))

/** How a due date reads next to a task: "Today", "Tomorrow", "Sun", "3 days late", "14 Dec". */
export function dueLabel(due: string, today: string) {
  const days = daysBetween(today, due)
  if (days === 0) return "Today"
  if (days === 1) return "Tomorrow"
  if (days === -1) return "Yesterday"
  if (days < -1) return `${-days} days late`
  if (days < 7) return weekday(due)
  return shortDay(due)
}

/** "24 days left", "due today", "3 days over". */
export function daysLeftLabel(daysLeft: number) {
  if (daysLeft === 0) return "due today"
  if (daysLeft < 0) return `${-daysLeft} ${-daysLeft === 1 ? "day" : "days"} over`
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`
}

export const count = (value: number) => whole.format(value)

export const decimal = (value: number) => oneDecimal.format(value)

/** "7h 12m" from hours as a decimal. */
export function hoursAndMinutes(hours: number) {
  const minutes = Math.round(hours * 60)
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`
}

/** "5:51 /km" from minutes per km as a decimal. */
export function pace(minutesPerKm: number) {
  const seconds = Math.round(minutesPerKm * 60)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} /km`
}

/** "3 hours ago" from an ISO timestamp. */
export function ago(timestamp: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - new Date(timestamp).getTime()) / 60_000))
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`
  const days = Math.round(hours / 24)
  return `${days} ${days === 1 ? "day" : "days"} ago`
}

export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${value === 1 ? one : many}`

/** "TickTick" or "Todoist", or a neutral name before one is chosen. */
export function taskAppName(taskApp: string | undefined) {
  if (taskApp === "ticktick") return "TickTick"
  if (taskApp === "todoist") return "Todoist"
  return "your task app"
}
