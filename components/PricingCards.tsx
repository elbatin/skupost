import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { SubscribeButton } from "@/app/pricing/SubscribeButton";

export function PricingCards() {
  return (
    <div className="flex w-full flex-col gap-space-5">
      <div className="grid w-full gap-space-5 sm:grid-cols-2">
        <Card>
          <h2 className="font-heading text-h2 font-semibold">Starter</h2>
          <p className="mt-space-2 font-heading text-h1 font-bold">$29</p>
          <p className="mt-space-2 text-small">30 generations each period.</p>
          <ul className="mt-space-4 flex flex-col gap-space-2 text-small">
            <li>13 text posts each run</li>
            <li>No images or video</li>
          </ul>
          <div className="mt-space-5">
            <SubscribeButton plan="starter" variant="primary" />
          </div>
        </Card>
        <Card className="border-signal bg-[color-mix(in_srgb,var(--signal)_6%,var(--paper))]">
          <h2 className="font-heading text-h2 font-semibold">Pro</h2>
          <p className="mt-space-2 font-heading text-h1 font-bold">$79</p>
          <p className="mt-space-2 text-small">150 generations each period.</p>
          <p className="mt-space-4 text-small font-semibold">Everything in Starter, plus:</p>
          <ul className="mt-space-2 flex flex-col gap-space-2 text-small">
            <li>150 generations each period (Starter is 30)</li>
          </ul>
          <div className="mt-space-5">
            <SubscribeButton plan="pro" variant="secondary" />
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
