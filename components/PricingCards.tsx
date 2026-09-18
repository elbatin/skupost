import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SubscribeButton, type PricingAction } from "@/app/pricing/SubscribeButton";
import type { BillingPlan } from "@/lib/billing/entitlement";
import {
  LAUNCH_DISCOUNT_CODE,
  LAUNCH_DISCOUNT_PERCENT,
  LIST_PRICE_PRO,
  LIST_PRICE_STARTER,
  launchAmount,
} from "@/lib/polar/launch-offer";

function CheckMark() {
  return (
    <span
      className="mt-0.5 grid h-5 w-5 shrink-0 place-content-center rounded-full border border-signal text-signal"
      aria-hidden="true"
    >
      <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none">
        <path
          d="M2.5 6.2 4.8 8.5 9.5 3.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function starterAction(plan: BillingPlan): PricingAction {
  if (plan === "starter") return "current";
  if (plan === "pro") return "included";
  return "subscribe";
}

function proAction(plan: BillingPlan): PricingAction {
  if (plan === "pro") return "current";
  if (plan === "starter") return "upgrade";
  return "subscribe";
}

function PlanPrice({ list, showLaunch }: { list: number; showLaunch: boolean }) {
  if (!showLaunch) {
    return (
      <p className="mt-space-4 font-heading text-h1 font-bold">
        ${list}
        <span className="ml-space-1 text-small font-normal">/month</span>
      </p>
    );
  }
  return (
    <div className="mt-space-4">
      <p className="font-heading text-h1 font-bold">
        ${launchAmount(list)}
        <span className="ml-space-1 text-small font-normal">/month</span>
      </p>
      <p className="mt-space-1 text-small">
        <span className="line-through">${list}</span> was the list price. {LAUNCH_DISCOUNT_CODE}{" "}
        is applied at checkout.
      </p>
    </div>
  );
}

export function PricingCards({
  currentPlan = "free",
  signedIn = false,
  checkoutPlan,
}: {
  currentPlan?: BillingPlan;
  signedIn?: boolean;
  checkoutPlan?: "starter" | "pro";
}) {
  return (
    <div className="flex w-full flex-col gap-space-5">
      {currentPlan === "free" ? (
        <p className="text-center text-small">
          Launch: {LAUNCH_DISCOUNT_PERCENT}% off Starter and Pro. Code{" "}
          <span className="font-semibold">{LAUNCH_DISCOUNT_CODE}</span> is
          applied at checkout.
        </p>
      ) : null}
      <div className="grid w-full items-stretch gap-space-5 sm:grid-cols-2">
        <Card className="flex flex-col text-left">
          <h2 className="font-heading text-h2 font-semibold">Starter</h2>
          <p className="mt-space-2 text-small">
            Thirty product pages a month. A week of copy from each link.
          </p>
          <PlanPrice list={LIST_PRICE_STARTER} showLaunch={currentPlan === "free"} />
          <div className="mt-space-5">
            <SubscribeButton
              plan="starter"
              variant="primary"
              signedIn={signedIn}
              action={starterAction(currentPlan)}
              autoStart={signedIn && checkoutPlan === "starter"}
            />
          </div>
          <ul className="mt-space-5 flex flex-col gap-space-3 text-small">
            <li className="flex items-start gap-space-3">
              <CheckMark />
              30 generations each period
            </li>
            <li className="flex items-start gap-space-3">
              <CheckMark />
              13 text posts each run
            </li>
            <li className="flex items-start gap-space-3">
              <CheckMark />
              Copy and share from the result page
            </li>
          </ul>
          <div className="mt-space-5 border-t border-border-subtle pt-space-4">
            <p className="text-small">Refund in the first 7 days.</p>
          </div>
        </Card>
        <Card className="flex flex-col border-signal bg-[color-mix(in_srgb,var(--signal)_8%,var(--paper))] text-left">
          <h2 className="font-heading text-h2 font-semibold">Pro</h2>
          <p className="mt-space-2 text-small">
            Catalogs that outgrow 30 pages a month. Five times the Starter runs.
          </p>
          <PlanPrice list={LIST_PRICE_PRO} showLaunch={currentPlan === "free"} />
          <div className="mt-space-5">
            <SubscribeButton
              plan="pro"
              variant="secondary"
              signedIn={signedIn}
              action={proAction(currentPlan)}
              autoStart={signedIn && checkoutPlan === "pro"}
            />
          </div>
          <ul className="mt-space-5 flex flex-col gap-space-3 text-small">
            <li className="flex items-start gap-space-3">
              <CheckMark />
              150 generations/period (5× more than Starter)
            </li>
            <li className="flex items-start gap-space-3">
              <CheckMark />
              Built for shops running many product pages
            </li>
            <li className="flex items-start gap-space-3">
              <CheckMark />
              Same 13 posts per run, more runs
            </li>
          </ul>
          <div className="mt-space-5 border-t border-border-subtle pt-space-4">
            <p className="text-small font-semibold">Everything in Starter, plus:</p>
            <ul className="mt-space-3 flex flex-col gap-space-2 text-small">
              <li className="flex items-start gap-space-3">
                <CheckMark />
                150 generations each period (Starter is 30)
              </li>
            </ul>
          </div>
        </Card>
      </div>
      <p className="text-center text-small">
        Refund in the first 7 days — email hello@skupost.com. See{" "}
        <Link href="/terms" className="underline">
          Terms
        </Link>
        .
      </p>
    </div>
  );
}
