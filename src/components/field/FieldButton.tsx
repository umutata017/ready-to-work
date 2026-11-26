import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * The app's buttons. Tall enough for gloves (min-h-tap), with crisp corners, a soft
 * shadow and clear hover / pressed / disabled states.
 */
const fieldButton = cva(
  "inline-flex min-h-tap w-full select-none items-center justify-center gap-2.5 rounded-xl px-5 text-base font-semibold transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-60 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-brand border border-input text-primary-foreground shadow-card hover:border-ring/60 hover:shadow-raised",
        change:
          "border border-change-border bg-change-fill text-foreground shadow-card hover:brightness-[0.98]",
        success: "bg-success text-success-foreground shadow-card hover:brightness-95",
        danger: "bg-destructive text-destructive-foreground shadow-card hover:brightness-95",
        tile: "flex-col gap-1 border border-border bg-card py-3 text-sm text-secondary-foreground shadow-card hover:border-input hover:bg-secondary min-h-[4.5rem]",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function FieldButton({
  className,
  variant,
  asChild,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof fieldButton> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(fieldButton({ variant }), className)} {...props} />;
}
