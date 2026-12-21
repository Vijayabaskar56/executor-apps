import type { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/cn.ts"

/** A text or number field. 16px text on phones stops iOS zooming the page when it takes focus. */
const FIELD_STYLE =
  "h-10 w-full min-w-0 rounded-control border border-line-strong bg-surface px-3 text-base text-ink transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-ink-3 focus:border-focus focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--focus)_20%,transparent)] disabled:opacity-50 sm:h-9 sm:text-sm"

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(FIELD_STYLE, className)} {...props} />
}

/** A native select in the field's look; the platform's own picker is the best one on a phone. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(FIELD_STYLE, "pr-8", className)} {...props} />
}

/** A label above a field, with an optional unit or hint on the right. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        {hint !== undefined && <span className="text-ink-3">{hint}</span>}
      </span>
      {children}
    </label>
  )
}
