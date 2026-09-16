import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SubscribeButton, type PricingAction } from "@/app/pricing/SubscribeButton";
import type { BillingPlan } from "@/lib/billing/entitlement";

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

export function PricingCards({
  currentPlan = "free",
  signedIn = false,
}: {
  currentPlan?: BillingPlan;
  signedIn?: boolean;
}) {
  return (
    <div className="flex w-full flex-col gap-space-5">
      <div className="grid w-full items-stretch gap-space-5 sm:grid-cols-2">
        <Card className="flex flex-col text-left">
          <h2 className="font-heading text-h2 font-semibold">Starter</h2>
          <p className="mt-space-2 text-small">
            Thirty product pages a month. A week of copy from each link.
          </p>
          <p className="mt-space-4 font-heading text-h1 font-bold">
            $29
            <span className="ml-space-1 text-small font-normal">/month</span>
          </p>
          <div className="mt-space-5">
            <SubscribeButton
              plan="starter"
              variant="primary"
              signedIn={signedIn}
              action={starterAction(currentPlan)}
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
            <p className="text-small font-semibold">Starter includes:</p>
            <ul className="mt-space-3 flex flex-col gap-space-2 text-small">
              <li>Reels, carousel, Stories, captions, and ads</li>
              <li>Copy and share from the result page</li>
            </ul>
          </div>
        </Card>
        <Card className="flex flex-col border-signal bg-[color-mix(in_srgb,var(--signal)_8%,var(--paper))] text-left">
          <h2 className="font-heading text-h2 font-semibold">Pro</h2>
          <p className="mt-space-2 text-small">
            Catalogs that outgrow 30 pages a month. Five times the Starter runs.
          </p>
          <p className="mt-space-4 font-heading text-h1 font-bold">
            $79
            <span className="ml-space-1 text-small font-normal">/month</span>
          </p>
          <div className="mt-space-5">
            <SubscribeButton
              plan="pro"
              variant="secondary"
              signedIn={signedIn}
              action={proAction(currentPlan)}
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
