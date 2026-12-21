import { X } from "lucide-react"
import { Dialog as RadixDialog } from "radix-ui"
import type { ReactNode } from "react"
import { Icon } from "@/lib/icons.tsx"
import { Button } from "./button.tsx"

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
}

/**
 * A small form over the page. It rises from the bottom edge on a phone and sits in the middle
 * on a wider screen; both fade and move a few pixels, so the page behind never jumps.
 */
export function Dialog({ open, onOpenChange, title, description, children }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/30 data-[state=closed]:animate-[fade-out_150ms_ease-in] data-[state=open]:animate-[fade-in_200ms_ease-out] dark:bg-black/50" />
        <RadixDialog.Content className="fixed inset-x-0 bottom-0 z-50 rounded-t-[20px] bg-surface p-5 pb-[max(20px,env(safe-area-inset-bottom))] shadow-pop outline-none data-[state=closed]:animate-[sheet-out_150ms_ease-in] data-[state=open]:animate-[sheet-in_250ms_var(--ease-out-quart)] sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[400px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[20px] sm:pb-5 sm:data-[state=closed]:animate-[pop-out_150ms_ease-in] sm:data-[state=open]:animate-[pop-in_200ms_var(--ease-out-quart)]">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <RadixDialog.Title className="text-base font-semibold text-ink">{title}</RadixDialog.Title>
              {description !== undefined && (
                <RadixDialog.Description className="mt-0.5 text-[13px] text-ink-2">{description}</RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mt-1 -mr-1.5">
                <Icon icon={X} />
              </Button>
            </RadixDialog.Close>
          </div>
          <div className="mt-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
