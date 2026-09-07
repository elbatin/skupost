"use client";

import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/Input";
import { createClient } from "@/lib/supabase/client";
import { CLAIM_STORAGE_KEY } from "@/lib/claim/storage";
import { CLAIM_UUID } from "@/lib/claim/types";
import { safeNextPath } from "@/lib/auth/safe-next";

function claimIdFromPage(): string | null {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("claim");
  if (fromQuery && CLAIM_UUID.test(fromQuery)) return fromQuery;
  const stored = sessionStorage.getItem(CLAIM_STORAGE_KEY);
  if (stored && CLAIM_UUID.test(stored)) return stored;
  return null;
}

function nextFromPage(): string {
  const params = new URLSearchParams(window.location.search);
  return safeNextPath(params.get("next"));
}

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function finishSignedIn(claimId: string | null) {
    if (claimId) {
      await fetch("/api/claim", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ generationId: claimId }),
      });
      sessionStorage.removeItem(CLAIM_STORAGE_KEY);
      window.location.assign(`/p/${claimId}`);
      return;
    }
    window.location.assign(nextFromPage());
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const claimId = claimIdFromPage();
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
      await finishSignedIn(claimId);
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
      const origin = (
        process.env.NEXT_PUBLIC_SITE_URL?.trim() || window.location.origin
      ).replace(/\/$/, "");
      const claimId = claimIdFromPage();
      const callback = new URL("/auth/callback", origin);
      if (claimId) {
        callback.searchParams.set("claim", claimId);
        callback.searchParams.set("next", `/p/${claimId}`);
      } else {
        const next = nextFromPage();
        if (next !== "/generate") callback.searchParams.set("next", next);
      }
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callback.toString() },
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
