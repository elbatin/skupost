"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { SubscriptionPanel } from "@/app/settings/SubscriptionPanel";
import { createClient } from "@/lib/supabase/client";
import type { BrandTone } from "@/lib/ai/types";
import type { SubscriptionView } from "@/lib/billing/subscription";

export function SettingsForm({
  email,
  initialTone,
  subscription,
}: {
  email: string;
  initialTone: BrandTone;
  subscription: SubscriptionView;
}) {
  const [tone, setTone] = useState<BrandTone>(initialTone);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        setError("Sign in to save writing style.");
        return;
      }
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ brand_tone: tone })
        .eq("id", user.id);
      if (updateError) {
        setError("Writing style could not be saved. Try Save again.");
        return;
      }
      setMessage("Writing style saved.");
    } catch {
      setError("Writing style could not be saved. Try Save again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col">
      <section className="flex flex-col gap-space-3">
        <h2 className="font-heading text-h2 font-semibold">Account</h2>
        <p className="text-small font-semibold">Email</p>
        <p className="text-body break-words">{email || "—"}</p>
      </section>

      <section className="mt-space-6 flex flex-col gap-space-4 border-t border-border-subtle pt-space-6">
        <h2 className="font-heading text-h2 font-semibold">Subscription</h2>
        <SubscriptionPanel view={subscription} />
      </section>

      <section className="mt-space-6 border-t border-border-subtle pt-space-6">
        <h2 className="font-heading text-h2 font-semibold">Preferences</h2>
        <form onSubmit={onSave} className="mt-space-4 flex flex-col gap-space-4">
          <label htmlFor="brand-tone" className="text-small font-semibold">
            Default writing style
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
            Save style
          </Button>
        </form>
      </section>

      {message ? <p className="mt-space-4 text-small">{message}</p> : null}
      {error ? <p className="mt-space-4 text-small text-alert">{error}</p> : null}
    </div>
  );
}
