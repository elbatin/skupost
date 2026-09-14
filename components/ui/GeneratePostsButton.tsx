"use client";

import { cn } from "@/lib/cn";

export type GeneratePhase = "idle" | "reading" | "writing" | "done";

type GeneratePostsButtonProps = {
  phase: GeneratePhase;
  disabled?: boolean;
  type?: "button" | "submit";
  onClick?: () => void;
  className?: string;
};

export function GeneratePostsButton({
  phase,
  disabled,
  type = "submit",
  onClick,
  className,
}: GeneratePostsButtonProps) {
  const busy = phase === "reading" || phase === "writing";
  const done = phase === "done";
  const label =
    phase === "reading"
      ? "Reading product page…"
      : phase === "writing"
        ? "Writing posts…"
        : done
          ? "Posts ready"
          : "Generate posts";

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-live="polite"
      className={cn(
        "relative inline-flex w-full min-w-0 shrink-0 items-center justify-center overflow-hidden rounded-md px-space-4 py-space-2 text-body font-semibold text-paper sm:w-fit sm:min-w-44",
        "bg-signal disabled:opacity-100",
        className,
      )}
    >
      {busy ? (
        <span
          className="generate-indeterminate pointer-events-none absolute inset-0 bg-ink/20"
          aria-hidden="true"
        />
      ) : null}
      <span className="relative z-[1] inline-flex items-center gap-space-2">
        {busy ? (
          <svg
            className="generate-spin h-4 w-4"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
            <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : done ? (
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
        {label}
      </span>
    </button>
  );
}
