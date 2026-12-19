import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PageShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col gap-space-6 px-6 py-12",
        className,
      )}
    >
      {children}
    </main>
  );
}
