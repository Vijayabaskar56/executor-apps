import { motion } from "motion/react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn.ts"

interface RingProps {
  /** Done so far. */
  value: number
  /** The full circle. Zero draws an empty track. */
  total: number
  size?: number
  strokeWidth?: number
  /** The arc's colour; defaults to the text ink so progress reads as part of the UI, not a data series. */
  color?: string
  /** What the ring measures, for screen readers, such as "2 of 5 steps done". */
  label: string
  /** Shown in the middle, such as an icon or a count. */
  children?: ReactNode
  className?: string
}

/** Progress around a circle. The arc springs to its new length when a step is ticked. */
export function Ring({ value, total, size = 36, strokeWidth = 3, color = "var(--ink)", label, children, className }: RingProps) {
  const radius = (size - strokeWidth) / 2
  const share = total > 0 ? Math.min(Math.max(value / total, 0), 1) : 0
  return (
    <span
      role="img"
      aria-label={label}
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth={strokeWidth} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: share, opacity: share > 0 ? 1 : 0 }}
          transition={{ pathLength: { type: "spring", duration: 0.6, bounce: 0 }, opacity: { duration: 0.1 } }}
        />
      </svg>
      {children !== undefined && <span className="relative grid place-items-center">{children}</span>}
    </span>
  )
}
