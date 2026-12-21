import { Tooltip } from "radix-ui"
import type { ReactNode } from "react"

/** Names an icon-only control on hover or keyboard focus. Needs the page's one Tooltip.Provider above it. */
export function Hint({ label, side = "top", children }: { label: string; side?: "top" | "right" | "bottom" | "left"; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={6}
          className="z-50 rounded-chip bg-primary px-2 py-1 text-xs font-medium text-on-primary shadow-pop data-[state=closed]:animate-[fade-out_100ms_ease-in] data-[state=delayed-open]:animate-[pop-in_150ms_var(--ease-out-quart)]"
        >
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
