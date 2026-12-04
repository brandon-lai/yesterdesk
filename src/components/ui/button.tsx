import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// De-generic pass (shadcn.md §4): named transition properties including
// `scale`, a 0.96 press under motion-safe that never fires when disabled,
// solid hover steps instead of /80 fills, 44px targets, and a focus ring that
// appears instantly.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding font-sans text-[13px] font-[560] tracking-[0.01em] whitespace-nowrap outline-none select-none transition-[background-color,color,box-shadow,scale] duration-150 ease-out-ui focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-(--ring-offset,var(--wall)) focus-visible:transition-none motion-safe:not-disabled:not-data-disabled:not-aria-[haspopup]:active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline:
          "bg-transparent text-on-wall shadow-[inset_0_0_0_1px_var(--hairline-on-wall)] hover:shadow-[inset_0_0_0_1px_var(--brass-300)] aria-expanded:shadow-[inset_0_0_0_1px_var(--brass-300)]",
        secondary:
          "bg-wall-deep text-on-wall hover:bg-[var(--oxblood-950)] aria-expanded:bg-[var(--oxblood-950)]",
        ghost:
          "bg-transparent text-on-wall-muted hover:text-on-wall aria-expanded:text-on-wall",
        paper:
          "bg-paper-sunk text-ink shadow-[inset_0_0_0_1px_var(--stone-300)] hover:bg-[var(--stone-200)]",
        wall: "bg-wall text-on-wall hover:bg-[var(--oxblood-700)]",
        "quiet-paper": "bg-transparent text-ink-muted hover:bg-paper-sunk hover:text-ink",
        destructive:
          "bg-transparent text-danger-on-paper shadow-[inset_0_0_0_1px_var(--danger-on-paper)] hover:bg-[var(--stone-100)]",
        link: "h-auto px-0 text-primary underline decoration-1 underline-offset-4 hover:text-primary-hover",
      },
      size: {
        default: "h-11 gap-2 px-4",
        sm: "h-9 gap-1.5 px-3 pointer-coarse:h-11",
        lg: "h-12 gap-2 px-5 text-[15px]",
        icon: "size-11",
        "icon-sm": "size-9 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
