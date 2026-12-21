import { AnimatePresence, motion, useIsPresent } from "motion/react"
import type { ReactNode } from "react"
import { cn } from "@/lib/cn.ts"
import { dueLabel, shortDay } from "@/lib/format.ts"
import { Check } from "./ui/check.tsx"

interface TaskItemProps {
  title: string
  /** For a step that stays in its list once done. A row that leaves its list shows ticked on the way out. */
  done?: boolean
  due?: string
  /** Today, to word the due date. */
  today: string
  /** A quiet second line, such as the goal the step belongs to. */
  context?: ReactNode
  onToggle: (done: boolean) => void
  /** For a task still being saved, which the task app cannot complete yet. */
  disabled?: boolean
}

/**
 * One tickable line: a goal step or a week or month task. Put these inside a TaskList so
 * a completed row stays for a beat, ticked and struck through, before it folds away.
 */
export function TaskItem({ title, done = false, due, today, context, onToggle, disabled = false }: TaskItemProps) {
  const isPresent = useIsPresent()
  const checked = done || !isPresent
  const late = due !== undefined && due < today && !checked
  return (
    <motion.li
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0, transition: { delay: 0.4, duration: 0.25, ease: [0.25, 1, 0.5, 1] } }}
      transition={{ duration: 0.25, ease: [0.25, 1, 0.5, 1] }}
      className="overflow-hidden border-line not-first:border-t"
    >
      <div className="flex items-start gap-3 py-2.5">
        <Check
          checked={checked}
          onChange={onToggle}
          label={`${checked ? "Reopen" : "Complete"} ${title}`}
          disabled={disabled || !isPresent}
          className="mt-px"
        />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm text-ink transition-colors duration-200", checked && "text-ink-3 line-through")}>{title}</p>
          {context !== undefined && <p className="mt-0.5 truncate text-[13px] text-ink-3">{context}</p>}
        </div>
        {due !== undefined && (
          <span className={cn("tabular mt-px shrink-0 text-[13px] whitespace-nowrap", late ? "font-medium text-ink" : "text-ink-3")}>
            {/* A done step's lateness no longer matters; its date says when it was due. */}
            {checked ? shortDay(due) : dueLabel(due, today)}
          </span>
        )}
      </div>
    </motion.li>
  )
}

/** The list TaskItems live in. It animates rows in and out but not on first paint. */
export function TaskList({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <ul className={className} aria-label={label}>
      <AnimatePresence initial={false}>{children}</AnimatePresence>
    </ul>
  )
}
