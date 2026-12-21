import { AnimatePresence, motion } from "motion/react"
import { cn } from "@/lib/cn.ts"

/**
 * A number that ticks over to its new value when it changes, such as a streak after a tap: the
 * old figure leaves upward as the new one arrives from below. Nothing moves on first load; only
 * a change the user caused is worth the motion.
 */
export function Rolling({ value, format = String, className }: { value: number; format?: (value: number) => string; className?: string }) {
  return (
    <span className={cn("relative inline-flex overflow-hidden", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          initial={{ y: "60%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "-60%", opacity: 0 }}
          transition={{ type: "spring", duration: 0.3, bounce: 0 }}
          className="inline-block"
        >
          {format(value)}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}
