import { motion } from "motion/react"
import { useId } from "react"
import { cn } from "@/lib/cn.ts"

interface SegmentedProps<Value extends string> {
  options: readonly { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
  /** What the control chooses, such as "Range". */
  label: string
  className?: string
}

/** A small switch between a few views. The selected pill slides to the new option. */
export function Segmented<Value extends string>({ options, value, onChange, label, className }: SegmentedProps<Value>) {
  const pillId = useId()
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-control bg-inset p-0.5", className)}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative h-7 rounded-[8px] px-2.5 text-[13px] font-medium transition-colors duration-150",
              selected ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {selected && (
              <motion.span
                layoutId={pillId}
                className="absolute inset-0 rounded-[8px] bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.08)] dark:bg-hover"
                transition={{ type: "spring", duration: 0.3, bounce: 0.15 }}
              />
            )}
            <span className="relative">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
