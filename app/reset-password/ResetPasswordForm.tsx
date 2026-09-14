"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const origin = (
        process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
      ).replace(/\/$/, "");
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/update-password`,
      });
      if (resetError) {
        setError("Could not send a reset link. Try again.");
        return;
      }
      setSent(true);
    } catch {
      setError("Could not send a reset link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-sm flex-col gap-space-6">
      <Link href="/login" className="w-fit text-small font-semibold underline">
        Back to log in
      </Link>
      <div className="flex flex-col gap-space-1">
        <h1 className="font-heading text-h1 font-bold">Reset password</h1>
        <p className="text-small text-ink/70">Enter your email. We will send a reset link.</p>
      </div>
      {sent ? (
        <p role="status" className="text-body">
          Check your email.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-space-4">
          <Input
            id="reset-email"
            name="email"
            type="email"
            label="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
          {error ? (
            <p role="alert" className="text-small text-alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" fullWidth loading={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
    </div>
  );
}
