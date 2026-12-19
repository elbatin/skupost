import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";

type ButtonProps = {
  variant?: Variant;
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

const variants: Record<Variant, string> = {
  primary: "bg-signal text-paper",
  secondary: "bg-transparent text-ink border border-border-subtle",
  ghost: "bg-transparent text-ink",
};

export function Button({
  variant = "primary",
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      {...props}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-disabled={isDisabled || undefined}
      className={cn(
        "inline-flex w-fit shrink-0 items-center justify-center rounded-md px-space-4 py-space-2 text-body font-semibold",
        fullWidth && "w-full",
        variants[variant],
        isDisabled && "opacity-40",
        className,
      )}
    >
      {children}
    </button>
  );
}
