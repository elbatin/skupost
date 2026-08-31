"use client";

import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) {
        const { error: signUpError } = await supabase.auth.signUp({ email, password });
        if (signUpError) {
          setError("Could not sign in. Check the email and password, then try Log in again.");
          return;
        }
      }
      window.location.assign("/generate");
    } catch {
      setError("Could not sign in. Check the email and password, then try Log in again.");
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${origin}/auth/callback` },
      });
      if (oauthError) {
        setError("Google sign-in could not start. Try Log in with email, or try again.");
      }
    } catch {
      setError("Google sign-in could not start. Try Log in with email, or try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex max-w-md flex-col gap-space-5">
      <form onSubmit={onSubmit} className="flex flex-col items-start gap-space-4">
        <Input
          id="email"
          label="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
        <label htmlFor="password" className="text-small font-semibold text-ink">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
          className="rounded-sm border border-border-subtle bg-paper px-space-3 py-space-2 text-body text-ink"
        />
        {error ? <p className="text-small text-alert">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-fit shrink-0 items-center justify-center rounded-md bg-signal px-space-4 py-space-2 text-body font-semibold text-paper disabled:opacity-40"
        >
          {busy ? "Signing in…" : "Log in"}
        </button>
      </form>
      <button
        type="button"
        onClick={onGoogle}
        disabled={busy}
        className="inline-flex w-fit shrink-0 items-center justify-center rounded-md border border-border-subtle bg-transparent px-space-4 py-space-2 text-body font-semibold text-ink disabled:opacity-40"
      >
        Continue with Google
      </button>
    </div>
  );
}
