import { CircleAlert, CircleCheck, type LucideIcon, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/cn.ts"
import { Icon } from "@/lib/icons.tsx"

export type GoalStatus = "on track" | "at risk" | "behind"

const looks: Record<GoalStatus, { icon: LucideIcon; color: string; label: string }> = {
  "on track": { icon: CircleCheck, color: "text-good", label: "On track" },
  "at risk": { icon: TriangleAlert, color: "text-warning", label: "At risk" },
  behind: { icon: CircleAlert, color: "text-critical", label: "Behind" },
}

/** Reads a goal's status from the plan; anything unknown counts as on track. */
export const asGoalStatus = (status: string): GoalStatus => (status === "at risk" || status === "behind" ? status : "on track")

/** A goal's status as an icon and a word. The colour sits on the icon only; the word stays in text ink. */
export function Status({ status, className }: { status: GoalStatus; className?: string }) {
  const look = looks[status]
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-ink", className)}>
      <Icon icon={look.icon} size={14} className={look.color} />
      {look.label}
    </span>
  )
}
