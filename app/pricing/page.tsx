import { PageShell } from "@/components/PageShell";
import { PricingCards } from "@/components/PricingCards";

export default function PricingPage() {
  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-h1 font-bold">Pricing</h1>
        <p className="mt-space-3 max-w-measure text-body">
          Choose a plan when you are ready to generate more posts.
        </p>
      </div>
      <PricingCards />
    </PageShell>
  );
}
