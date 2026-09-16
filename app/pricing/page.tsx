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
              : "Choose a plan when you are ready to generate more posts."}
        </p>
      </div>
      <PricingCards currentPlan={plan} signedIn={signedIn} />
    </PageShell>
  );
}
