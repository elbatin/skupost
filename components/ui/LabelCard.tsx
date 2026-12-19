import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type LabelCardProps = {
  sku: string;
  children: ReactNode;
  className?: string;
};

export function LabelCard({ sku, children, className }: LabelCardProps) {
  return (
    <article className={cn("label-card min-w-0 overflow-hidden px-space-4 pb-space-4", className)}>
      <p className="font-mono text-mono-label font-normal uppercase tracking-[0.12em] text-ink">
        {sku}
      </p>
      <div className="mt-space-3 break-words text-body text-ink">{children}</div>
    </article>
  );
}
