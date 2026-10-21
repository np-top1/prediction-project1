import type { ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3.5 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        solid: "bg-ink text-white hover:bg-[#263b35]",
        outline: "border border-line bg-white text-ink hover:border-ink/30 hover:bg-paper",
        ghost: "text-muted hover:bg-paper hover:text-ink",
        subtle: "bg-[#fff1eb] text-[#bf482e] hover:bg-[#ffe4d9]",
      },
      size: {
        default: "",
        icon: "!h-10 !w-10 !min-h-0 !p-0",
      },
    },
    defaultVariants: { variant: "solid", size: "default" },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { iconOnly?: boolean };

export function Button({ variant, size, iconOnly = false, className, ...props }: ButtonProps) {
  return (
    <button
      className={cn(buttonVariants({ variant, size: iconOnly ? "icon" : size }), className)}
      {...props}
    />
  );
}