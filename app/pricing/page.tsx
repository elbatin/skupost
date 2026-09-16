import { PageShell } from "@/components/PageShell";
import { PricingCards } from "@/components/PricingCards";
import { getBillingPlan } from "@/lib/billing/entitlement";

export default async function PricingPage() {
  const { signedIn, plan } = await getBillingPlan();

  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-h1 font-bold">Pricing</h1>
        <p className="mt-space-3 max-w-measure text-body">
          {plan === "starter"
            ? "You are on Starter. Upgrade to Pro for 150 generations each period."
            : plan === "pro"
              ? "You are on Pro, the highest plan."
              : "Three free generations after you log in. Then Starter is $29 for 30 runs a month, Pro is $79 for 150."}
        </p>
      </div>
      <PricingCards currentPlan={plan} signedIn={signedIn} />
    </PageShell>
  );
}
