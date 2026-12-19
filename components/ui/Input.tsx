import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type InputProps = {
  variant?: "text" | "url";
  error?: string;
  label: string;
  id: string;
} & InputHTMLAttributes<HTMLInputElement>;

export function Input({
  variant = "text",
  error,
  label,
  id,
  className,
  type,
  ...props
}: InputProps) {
  const errorId = `${id}-error`;
  const isUrl = variant === "url";

  return (
    <div className="flex flex-col gap-space-1">
      <label htmlFor={id} className="text-small font-semibold text-ink">
        {label}
      </label>
      <input
        id={id}
        type={isUrl ? "url" : (type ?? "text")}
        inputMode={isUrl ? "url" : undefined}
        autoComplete={isUrl ? "url" : props.autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "w-full min-w-0 rounded-sm border bg-paper px-space-3 py-space-2 text-body text-ink",
          error ? "border-alert" : "border-border-subtle",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-small text-alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
