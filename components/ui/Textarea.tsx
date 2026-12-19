import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type TextareaProps = {
  label: string;
  id: string;
  error?: string;
} & TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, id, error, className, ...props },
  ref,
) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-space-1">
      <label htmlFor={id} className="text-small font-semibold text-ink">
        {label}
      </label>
      <textarea
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "min-h-32 w-full min-w-0 resize-y rounded-sm border bg-paper px-space-3 py-space-2 text-body text-ink",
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
});
