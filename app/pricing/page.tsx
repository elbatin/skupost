import { PageShell } from "@/components/PageShell";
import { PricingCards } from "@/components/PricingCards";
import { getBillingPlan } from "@/lib/billing/entitlement";
import {
  LAUNCH_DISCOUNT_CODE,
  LIST_PRICE_PRO,
  LIST_PRICE_STARTER,
  launchAmount,
} from "@/lib/polar/launch-offer";

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const { signedIn, plan } = await getBillingPlan();
  const params = await searchParams;
  const checkoutPlan = params.plan === "starter" || params.plan === "pro" ? params.plan : undefined;

  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-h1 font-bold">Pricing</h1>
        <p className="mt-space-3 max-w-measure text-body">
          {plan === "starter"
            ? "You are on Starter. Upgrade to Pro for 150 generations each period."
            : plan === "pro"
              ? "You are on Pro, the highest plan."
              : `Three free generations after you log in. Then Starter is $${launchAmount(LIST_PRICE_STARTER)} for 30 runs a month, Pro is $${launchAmount(LIST_PRICE_PRO)} for 150 (list $${LIST_PRICE_STARTER} / $${LIST_PRICE_PRO}). Code ${LAUNCH_DISCOUNT_CODE} is applied at checkout.`}
        </p>
      </div>
      <PricingCards currentPlan={plan} signedIn={signedIn} checkoutPlan={checkoutPlan} />
    </PageShell>
  );
}
