"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";

export type PricingAction = "subscribe" | "upgrade" | "current" | "included";

export function SubscribeButton({
  plan,
  variant,
  signedIn,
  action,
  label: labelOverride,
}: {
  plan: "starter" | "pro";
  variant: "primary" | "secondary";
  signedIn: boolean;
  action: PricingAction;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (action === "current") {
    return (
      <p className="text-small font-semibold" aria-current="true">
        Current plan
      </p>
    );
  }

  if (action === "included") {
    return <p className="text-small">Included in Pro</p>;
  }

  const label = labelOverride ?? (action === "upgrade" ? "Upgrade" : "Subscribe");
  const loginNext = "/pricing";

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      if (response.status === 401) {
        window.location.assign(`/login?next=${loginNext}`);
        return;
      }
      const raw = await response.text();
      let payload: { url?: string; error?: { message: string } } = {};
      if (raw.trim()) {
        try {
          payload = JSON.parse(raw) as typeof payload;
        } catch {
          setError(`Checkout could not start. Try ${label} again in a minute.`);
          return;
        }
      }
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? `Checkout could not start. Try ${label} again in a minute.`);
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError(`Checkout could not start. Try ${label} again in a minute.`);
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn) {
    return (
      <Link
        href={`/login?next=${loginNext}`}
        className="relative z-10 inline-flex w-fit shrink-0 items-center justify-center rounded-md bg-signal px-space-4 py-space-2 text-body font-semibold text-paper"
      >
        Subscribe
      </Link>
    );
  }

  return (
    <div className="flex flex-col items-start gap-space-2">
      <Button
        type="button"
        variant={variant}
        loading={busy}
        onClick={onClick}
        className="relative z-10 w-full sm:w-fit"
      >
        {busy ? "Starting…" : label}
      </Button>
      {error ? <p className="text-small text-alert">{error}</p> : null}
    </div>
  );
}
