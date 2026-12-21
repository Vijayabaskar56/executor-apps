import {
  Activity,
  BookOpen,
  Code,
  Droplets,
  Dumbbell,
  Footprints,
  GraduationCap,
  Languages,
  type LucideIcon,
  MoonStar,
  Mountain,
  NotebookPen,
  PersonArmsSpread,
  PersonCycling,
  PersonRunning,
  PersonSwimming,
  PiggyBank,
  Pill,
  Plane,
  Repeat,
  Rocket,
  Sunrise,
  Target,
  Wind,
  Zap,
} from "lucide-react"

/** Every icon in the page is drawn at this weight, so they read as one set. */
const STROKE_WIDTH = 1.75

/** A lucide icon at the page's one stroke weight. Decorative unless given a label. */
export function Icon({ icon: Glyph, size = 16, className, label }: { icon: LucideIcon; size?: number; className?: string; label?: string }) {
  return (
    <Glyph
      size={size}
      strokeWidth={STROKE_WIDTH}
      className={className}
      aria-hidden={label === undefined ? true : undefined}
      aria-label={label}
      role={label === undefined ? undefined : "img"}
    />
  )
}

type Rule = readonly [pattern: RegExp, icon: LucideIcon]

const firstMatch = (rules: readonly Rule[], text: string, fallback: LucideIcon) =>
  rules.find(([pattern]) => pattern.test(text))?.[1] ?? fallback

// Icons are picked from the words people tend to use. Anything unmatched gets the fallback, so a
// rule here is a nicety, never a requirement.

const goalRules: readonly Rule[] = [
  [/marathon|run|race|10k|5k/i, PersonRunning],
  [/read|book/i, BookOpen],
  [/ship|launch|side project|build|startup|app\b/i, Rocket],
  [/kg|strength|gym|weight|fit|muscle/i, Dumbbell],
  [/save|money|budget|debt|invest/i, PiggyBank],
  [/learn|course|study|degree|certif/i, GraduationCap],
  [/language|spanish|french|german|japanese/i, Languages],
  [/travel|trip|visit/i, Plane],
  [/write|blog|novel|journal/i, NotebookPen],
]

const habitRules: readonly Rule[] = [
  [/meditat|breath|mindful/i, Wind],
  [/stretch|yoga|mobility/i, PersonArmsSpread],
  [/read|book|pages/i, BookOpen],
  [/gym|lift|strength|workout|push-?up/i, Dumbbell],
  [/run|jog/i, PersonRunning],
  [/walk|steps/i, Footprints],
  [/water|drink|hydrat/i, Droplets],
  [/sleep|bed/i, MoonStar],
  [/journal|write|diary/i, NotebookPen],
  [/pill|vitamin|medic/i, Pill],
  [/wake|rise|early/i, Sunrise],
  [/code|practice|piano|guitar/i, Code],
  [/language|duolingo/i, Languages],
]

/** The session types the server sends; anything else is "other". */
const sessionIcons: Record<string, LucideIcon> = {
  running: PersonRunning,
  strength: Dumbbell,
  walking: Footprints,
  cycling: PersonCycling,
  swimming: PersonSwimming,
  yoga: PersonArmsSpread,
  hiking: Mountain,
  hiit: Zap,
}

/** The icon for a goal, picked from its title. */
export const goalIcon = (title: string) => firstMatch(goalRules, title, Target)

export const habitIcon = (name: string) => firstMatch(habitRules, name, Repeat)

export const sessionIcon = (type: string) => sessionIcons[type] ?? Activity
