"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function SubscribeButton({
  plan,
  variant,
}: {
  plan: "starter" | "pro";
  variant: "primary" | "secondary";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        window.location.assign("/login?next=/pricing");
        return;
      }
      const payload = (await response.json()) as {
        url?: string;
        error?: { message: string };
      };
      if (!response.ok || !payload.url) {
        setError(payload.error?.message ?? "Checkout could not start. Try Subscribe again in a minute.");
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError("Checkout could not start. Try Subscribe again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-space-2">
      <Button type="button" variant={variant} loading={busy} onClick={onClick}>
        {busy ? "Starting…" : "Subscribe"}
      </Button>
      {error ? <p className="text-small text-alert">{error}</p> : null}
    </div>
  );
}
