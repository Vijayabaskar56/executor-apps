import { motion } from "motion/react"
import { cn } from "@/lib/cn.ts"

const sizes = {
  sm: { box: "size-[18px]", tick: 10 },
  md: { box: "size-[22px]", tick: 12 },
  lg: { box: "size-9", tick: 18 },
} as const

interface CheckProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** What ticking this does, such as "Complete Long run" — the box has no text of its own. */
  label: string
  size?: keyof typeof sizes
  disabled?: boolean
  className?: string
}

/**
 * A round tick box. The fill and the tick animate the moment it is pressed, because the change
 * is shown before the server answers.
 */
export function Check({ checked, onChange, label, size = "md", disabled = false, className }: CheckProps) {
  const { box, tick } = sizes[size]
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        // The 44px hit area is larger than the box; the pseudo-element takes the taps around it.
        "relative grid shrink-0 place-items-center rounded-full border transition-[background-color,border-color,transform] duration-150 ease-out-quart before:absolute before:-inset-2.5 active:scale-90 disabled:opacity-40",
        box,
        checked ? "border-primary bg-primary text-on-primary" : "border-line-strong hover:border-ink-3",
        className,
      )}
    >
      <svg width={tick} height={tick} viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <motion.path
          d="M2.5 6.4 4.9 8.8 9.6 3.6"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ pathLength: { type: "spring", duration: 0.35, bounce: 0 }, opacity: { duration: 0.1 } }}
        />
      </svg>
    </button>
  )
}
