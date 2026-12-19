import type { ReactNode } from "react";

type ErrorStateProps = {
  title?: string;
  body?: string;
  action?: ReactNode;
};

export function ErrorState({
  title = "Could not finish that step",
  body = "Check the product link and try Generate again.",
  action,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col gap-space-3">
      <h2 className="font-heading text-h2 font-semibold text-alert">{title}</h2>
      <p className="text-body text-ink">{body}</p>
      {action}
    </div>
  );
}
