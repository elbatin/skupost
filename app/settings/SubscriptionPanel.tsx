"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SubscribeButton } from "@/app/pricing/SubscribeButton";
import type { SubscriptionView } from "@/lib/billing/subscription";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-space-1">
      <p className="text-small font-semibold">{label}</p>
      <p className="text-body">{value}</p>
    </div>
  );
}

export function SubscriptionPanel({ view }: { view: SubscriptionView }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [showPortal, setShowPortal] = useState(view.canUpdatePayment);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function onCancel() {
    setCancelBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/billing/cancel", {
        method: "POST",
        credentials: "include",
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        currentPeriodEnd?: string | null;
        error?: { message: string };
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error?.message ?? "The subscription could not be canceled.");
        return;
      }
      setConfirming(false);
      const end = payload.currentPeriodEnd
        ? new Intl.DateTimeFormat("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          }).format(new Date(payload.currentPeriodEnd))
        : null;
      setMessage(
        end
          ? `Canceled. You keep ${view.planLabel} until ${end}, then the plan becomes Free.`
          : `Canceled. You keep ${view.planLabel} until the current period ends, then the plan becomes Free.`,
      );
      router.refresh();
    } catch {
      setError("The subscription could not be canceled.");
    } finally {
      setCancelBusy(false);
    }
  }

  async function onUpdateCard() {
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
        setShowPortal(false);
        setError(payload.error?.message ?? "Polar could not open a card update page.");
        return;
      }
      window.location.assign(payload.url);
    } catch {
      setError("Polar could not open a card update page.");
    } finally {
      setPortalBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-space-5">
      <div className="flex flex-col gap-space-4">
        <Row label="Plan" value={view.planLabel} />
        {view.plan !== "free" ? <Row label="Status" value={view.statusLabel} /> : null}
        {view.periodLabel ? (
          <Row
            label={view.statusKind === "canceled" ? "Ends" : "Current period"}
            value={view.periodLabel}
          />
        ) : null}
        {view.usageLabel ? <Row label="Usage" value={view.usageLabel} /> : null}
        {view.paymentLabel ? <Row label="Payment method" value={view.paymentLabel} /> : null}
      </div>

      {view.accessNote ? (
        <p className={view.statusKind === "past_due" ? "text-small text-alert" : "text-small"}>
          {view.accessNote}
        </p>
      ) : null}

      <div className="flex flex-col items-start gap-space-3">
        {view.canSubscribe ? (
          <Link
            href="/pricing"
            className="inline-flex w-fit shrink-0 items-center justify-center rounded-md bg-signal px-space-4 py-space-2 text-body font-semibold text-paper"
          >
            Subscribe
          </Link>
        ) : null}

        {view.canUpgrade ? (
          <SubscribeButton
            plan="pro"
            variant="primary"
            signedIn
            action="upgrade"
            label="Upgrade to Pro"
          />
        ) : null}

        {view.plan === "pro" && view.statusKind === "active" ? (
          <p className="text-small">Pro is the highest plan.</p>
        ) : null}

        {showPortal ? (
          <Button
            type="button"
            variant="secondary"
            loading={portalBusy}
            onClick={onUpdateCard}
            className="w-full sm:w-fit"
          >
            Update payment method
          </Button>
        ) : null}

        {view.canCancel && !confirming ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setConfirming(true);
              setError(null);
            }}
            className="w-full sm:w-fit"
          >
            Cancel subscription
          </Button>
        ) : null}

        {view.canCancel && confirming ? (
          <div className="flex w-full flex-col gap-space-3 border-t border-border-subtle pt-space-4">
            <p className="text-small">
              Cancel {view.planLabel}? You keep access until the current period ends. After that,
              the plan becomes Free.
            </p>
            <div className="flex flex-wrap gap-space-3">
              <Button
                type="button"
                variant="secondary"
                loading={cancelBusy}
                onClick={onCancel}
                className="w-full sm:w-fit"
              >
                Confirm cancel
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={cancelBusy}
                onClick={() => setConfirming(false)}
                className="w-full sm:w-fit"
              >
                Keep plan
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {message ? <p className="text-small">{message}</p> : null}
      {error ? <p className="text-small text-alert">{error}</p> : null}
    </Card>
  );
}
