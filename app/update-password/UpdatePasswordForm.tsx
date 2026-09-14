"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";

export function UpdatePasswordForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("Could not update password. Open the reset link again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Could not update password. Open the reset link again.");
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
        <h1 className="font-heading text-h1 font-bold">Set a new password</h1>
        <p className="text-small text-ink/70">Choose a new password for this account.</p>
      </div>
      {done ? (
        <p role="status" className="text-body">
          Password updated. You can{" "}
          <Link href="/login" className="font-semibold underline">
            log in
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-space-4">
          <Input
            id="new-password"
            name="password"
            type="password"
            label="New password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
          {error ? (
            <p role="alert" className="text-small text-alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" fullWidth loading={busy}>
            {busy ? "Saving…" : "Update password"}
          </Button>
        </form>
      )}
    </div>
  );
}
