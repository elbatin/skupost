"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { createClient } from "@/lib/supabase/client";
import type { BrandTone } from "@/lib/ai/types";

export function SettingsForm({
  email,
  plan,
  initialTone,
}: {
  email: string;
  plan: string;
  initialTone: BrandTone;
}) {
  const [tone, setTone] = useState<BrandTone>(initialTone);
  const [busy, setBusy] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const planLabel = plan === "pro" ? "Pro" : plan === "starter" ? "Starter" : "Free";

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Sign in to save voice.");
        return;
      }
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ brand_tone: tone })
        .eq("id", user.id);
      if (updateError) {
        setError("Voice could not be saved. Try Save voice again.");
        return;
      }
      setMessage("Voice saved.");
    } catch {
      setError("Voice could not be saved. Try Save voice again.");
    } finally {
      setBusy(false);
    }
  }

  async function onPortal() {
    setPortalBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        credentials: "include",
      });
      const payload = (await response.json()) as {
        url?: string;
        error?: { message: string };
      };
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? "Open Polar to manage the plan.");
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError("Open Polar to manage the plan.");
    } finally {
      setPortalBusy(false);
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col">
      <section className="flex flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Account</h2>
        <p className="text-small font-semibold">Email</p>
        <p className="text-body break-words">{email || "—"}</p>
      </section>

      <section className="mt-space-6 flex flex-col gap-space-3 border-t border-border-subtle pt-space-6">
        <h2 className="font-heading text-h2 font-semibold">Subscription</h2>
        <p className="text-small font-semibold">Plan</p>
        <p className="text-body">{planLabel}</p>
        <Button
          type="button"
          variant="secondary"
          loading={portalBusy}
          onClick={onPortal}
          className="w-full sm:w-fit"
        >
          Manage on Polar
        </Button>
      </section>

      <section className="mt-space-6 border-t border-border-subtle pt-space-6">
        <h2 className="font-heading text-h2 font-semibold">Preferences</h2>
        <form onSubmit={onSave} className="mt-space-4 flex flex-col gap-space-4">
          <label htmlFor="brand-tone" className="text-small font-semibold">
            Default voice
          </label>
          <select
            id="brand-tone"
            value={tone}
            onChange={(event) => setTone(event.target.value as BrandTone)}
            className="w-full rounded-sm border border-border-subtle bg-paper px-space-3 py-space-2 text-body text-ink"
          >
            <option value="direct">Direct</option>
            <option value="playful">Playful</option>
            <option value="premium">Premium</option>
          </select>
          <Button type="submit" variant="secondary" loading={busy} className="w-full sm:w-fit">
            Save voice
          </Button>
        </form>
      </section>

      {message ? <p className="mt-space-4 text-small">{message}</p> : null}
      {error ? <p className="mt-space-4 text-small text-alert">{error}</p> : null}
    </div>
  );
}
