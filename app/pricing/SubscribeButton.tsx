"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { loginHref } from "@/lib/auth/safe-next";
import { trackFunnel } from "@/lib/attribution/track";

export type PricingAction = "subscribe" | "upgrade" | "current" | "included";

const starting = new Set<string>();

export function SubscribeButton({
  plan,
  variant,
  signedIn,
  action,
  label: labelOverride,
  autoStart = false,
}: {
  plan: "starter" | "pro";
  variant: "primary" | "secondary";
  signedIn: boolean;
  action: PricingAction;
  label?: string;
  autoStart?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const label = labelOverride ?? (action === "upgrade" ? "Upgrade" : "Subscribe");
  const loginNext = `/pricing?plan=${plan}`;
  const canCheckout = action === "subscribe" || action === "upgrade";

  async function startCheckout() {
    trackFunnel("checkout_start");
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
        window.location.assign(loginHref(loginNext));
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
        setError(
          payload.error?.message ??
            (action === "upgrade"
              ? "Couldn't open the upgrade. Email hello@skupost.com and we'll switch your plan."
              : `Checkout could not start. Try ${label} again in a minute.`),
        );
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError(
        action === "upgrade"
          ? "Couldn't open the upgrade. Email hello@skupost.com and we'll switch your plan."
          : `Checkout could not start. Try ${label} again in a minute.`,
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!autoStart || !signedIn || !canCheckout) return;
    if (starting.has(plan)) return;
    starting.add(plan);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("plan") === plan) {
        url.searchParams.delete("plan");
        window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      /* ignore */
    }
    void startCheckout().finally(() => {
      starting.delete(plan);
    });
  }, [autoStart, signedIn, canCheckout, plan]);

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

  if (!signedIn) {
    return (
      <Link
        href={loginHref(loginNext)}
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
        onClick={() => void startCheckout()}
        className="relative z-10 w-full sm:w-fit"
      >
        {busy ? "Starting…" : label}
      </Button>
      {error ? <p className="text-small text-alert">{error}</p> : null}
    </div>
  );
}
