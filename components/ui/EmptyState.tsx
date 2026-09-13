import type { ReactNode } from "react";

type EmptyStateProps = {
  title?: string;
  body?: string;
  action?: ReactNode;
};

export function EmptyState({
  title = "No posts yet",
  body = "Paste a product link to generate a week of posts.",
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col gap-space-3">
      <h2 className="font-heading text-h2 font-semibold text-ink break-words">{title}</h2>
      {body ? <p className="text-body text-ink break-words">{body}</p> : null}
      {action}
    </div>
  );
}
