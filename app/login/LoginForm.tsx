"use client";

import { useEffect, useState, type FormEvent, type SVGProps } from "react";
import { trackFunnel } from "@/lib/attribution/track";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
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

function mapAuthError(message: string | undefined): string {
  const raw = (message ?? "").toLowerCase();
  if (raw.includes("invalid login") || raw.includes("invalid_credentials") || raw.includes("invalid email or password")) {
    return "Invalid email or password";
  }
  if (raw.includes("user already") || raw.includes("already registered") || raw.includes("already been registered") || raw.includes("user_already_exists")) {
    return "Email already in use";
  }
  if (raw.includes("user not found") || raw.includes("user_not_found")) {
    return "User not found";
  }
  return "Could not complete that. Try again.";
}

function GoogleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
      <path d="M12.479,14.265v-3.279h11.049c0.108,0.571,0.164,1.247,0.164,1.979c0,2.46-0.672,5.502-2.84,7.669 C18.744,22.829,16.051,24,12.483,24C5.869,24,0.308,18.613,0.308,12S5.869,0,12.483,0c3.659,0,6.265,1.436,8.223,3.307L18.392,5.62 c-1.404-1.317-3.307-2.341-5.913-2.341C7.65,3.279,3.873,7.171,3.873,12s3.777,8.721,8.606,8.721c3.132,0,4.916-1.258,6.059-2.401 c0.927-0.927,1.537-2.251,1.777-4.059L12.479,14.265z" />
    </svg>
  );
}

export function LoginForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    trackFunnel("signup_view");
  }, []);

  async function finishSignedIn(claimId: string | null) {
    try {
      await fetch("/api/attribution", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
      });
    } catch {
      /* account is already signed in */
    }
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

  function emailRedirectTo(): string {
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
    return callback.toString();
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = createClient();
      const trimmed = email.trim();
      if (mode === "signup") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmed,
          password,
          options: { emailRedirectTo: emailRedirectTo() },
        });
        if (signUpError) {
          setError(mapAuthError(signUpError.message));
          return;
        }
        if (!data.session) {
          trackFunnel("signup_done");
          setNotice("Check your email to confirm your account.");
          return;
        }
        trackFunnel("signup_done");
        await finishSignedIn(claimIdFromPage());
        return;
      }

      const claimId = claimIdFromPage();
      const signIn = supabase.auth.signInWithPassword({
        email: trimmed,
        password,
      });
      const timed = await Promise.race([
        signIn,
        new Promise<{ data: { session: null }; error: { message: string } }>((resolve) => {
          window.setTimeout(
            () => resolve({ data: { session: null }, error: { message: "timeout" } }),
            20000,
          );
        }),
      ]);
      if (timed.error || !timed.data.session) {
        setError(mapAuthError(timed.error?.message));
        return;
      }
      await finishSignedIn(claimId);
    } catch {
      setError("Could not complete that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: emailRedirectTo() },
      });
      if (oauthError) {
        setError("Google sign-in could not start. Try email, or try again.");
      }
    } catch {
      setError("Google sign-in could not start. Try email, or try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative mx-auto flex w-full min-w-0 max-w-sm flex-col gap-space-6">
      <Link
        href="/"
        className="inline-flex w-fit items-center text-small font-semibold text-ink"
      >
        Home
      </Link>

      <div className="flex min-w-0 flex-col gap-space-1">
        <p className="font-heading text-h2 font-semibold">Skupost</p>
        <h1 className="font-heading text-h1 font-bold tracking-wide">
          {mode === "login" ? "Log in" : "Create an account"}
        </h1>
        <p className="text-small text-ink/70">
          {mode === "login"
            ? "Sign in to keep your generations."
            : "Sign up with email. Confirm the message we send."}
        </p>
      </div>

      <div className="flex gap-space-2">
        <button
          type="button"
          className={`rounded-md px-space-3 py-space-2 text-small font-semibold ${
            mode === "login" ? "bg-ink text-paper" : "border border-border-subtle bg-transparent text-ink"
          }`}
          onClick={() => {
            setMode("login");
            setError(null);
            setNotice(null);
          }}
        >
          Log in
        </button>
        <button
          type="button"
          className={`rounded-md px-space-3 py-space-2 text-small font-semibold ${
            mode === "signup" ? "bg-ink text-paper" : "border border-border-subtle bg-transparent text-ink"
          }`}
          onClick={() => {
            setMode("signup");
            setError(null);
            setNotice(null);
          }}
        >
          Sign up
        </button>
      </div>

      <Button
        type="button"
        variant="secondary"
        fullWidth
        loading={busy}
        onClick={onGoogle}
        className="h-11 border-ink bg-paper text-ink"
      >
        <span className="inline-flex items-center justify-center gap-space-2">
          <GoogleIcon className="size-4 shrink-0" />
          Continue with Google
        </span>
      </Button>

      <div className="flex items-center gap-space-3">
        <span className="h-px flex-1 bg-border-subtle" />
        <span className="text-small text-ink/70">Or continue with</span>
        <span className="h-px flex-1 bg-border-subtle" />
      </div>

      <form onSubmit={onSubmit} className="flex min-w-0 flex-col gap-space-4">
        <Input
          id="email"
          name="email"
          type="email"
          label="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
        <Input
          id="password"
          name="password"
          type="password"
          label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          required
        />
        {mode === "login" ? (
          <Link href="/reset-password" className="w-fit text-small font-semibold underline">
            Forgot password?
          </Link>
        ) : null}
        {error ? (
          <p role="alert" className="text-small text-alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="text-small">
            {notice}
          </p>
        ) : null}
        <Button type="submit" variant="primary" fullWidth loading={busy}>
          {busy ? (mode === "login" ? "Signing in…" : "Creating…") : mode === "login" ? "Log in" : "Create account"}
        </Button>
      </form>

      {mode === "login" ? (
        <p className="text-small">
          New here?{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setMode("signup");
              setError(null);
              setNotice(null);
            }}
          >
            Sign up
          </button>
        </p>
      ) : (
        <p className="text-small">
          Already have an account?{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              setMode("login");
              setError(null);
              setNotice(null);
            }}
          >
            Log in
          </button>
        </p>
      )}
    </div>
  );
}
