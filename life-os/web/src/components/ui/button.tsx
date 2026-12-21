import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"
import { cn } from "@/lib/cn.ts"

const buttonStyles = cva(
  // The press scales at once and eases back, so a tap is felt before anything else happens.
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-control font-medium whitespace-nowrap select-none transition-[background-color,color,transform,opacity] duration-150 ease-out-quart active:scale-[0.97] active:duration-75 disabled:opacity-40 disabled:active:scale-100",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:opacity-90",
        secondary: "bg-inset text-ink hover:bg-hover",
        outline: "border border-line-strong text-ink hover:bg-inset",
        ghost: "text-ink-2 hover:bg-inset hover:text-ink",
      },
      size: {
        sm: "h-7 px-2.5 text-[13px]",
        md: "h-8 px-3 text-[13px]",
        lg: "h-10 px-4 text-sm",
        icon: "size-8",
        "icon-sm": "size-7",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
)

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles>

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles({ variant, size }), className)} {...props} />
}

export type ButtonLinkProps = ComponentProps<"a"> & VariantProps<typeof buttonStyles>

/** A link that looks like a button, for an action that moves to another section. */
export function ButtonLink({ className, variant, size, ...props }: ButtonLinkProps) {
  return <a className={cn(buttonStyles({ variant, size }), className)} {...props} />
}
