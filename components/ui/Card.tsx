import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CardProps = {
  children: ReactNode;
} & HTMLAttributes<HTMLDivElement>;

export function Card({ children, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-md border border-border-subtle bg-paper p-space-5 shadow-lift",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
