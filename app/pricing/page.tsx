import { Card } from "@/components/ui/Card";
import { SubscribeButton } from "@/app/pricing/SubscribeButton";

export default function PricingPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-8 px-space-6 py-space-8">
      <div>
        <h1 className="font-heading text-h1 font-bold">Pricing</h1>
        <p className="mt-space-3 max-w-measure text-body">
          Choose a plan when you are ready to generate more posts.
        </p>
      </div>
      <div className="grid gap-space-5 sm:grid-cols-2">
        <Card>
          <h2 className="font-heading text-h2 font-semibold">Starter</h2>
          <p className="mt-space-2 font-heading text-h1 font-bold">$29</p>
          <p className="mt-space-2 text-small">30 generations each period.</p>
          <div className="mt-space-5">
            <SubscribeButton plan="starter" variant="primary" />
          </div>
        </Card>
        <Card>
          <h2 className="font-heading text-h2 font-semibold">Pro</h2>
          <p className="mt-space-2 font-heading text-h1 font-bold">$79</p>
          <p className="mt-space-2 text-small">150 generations each period.</p>
          <div className="mt-space-5">
            <SubscribeButton plan="pro" variant="secondary" />
          </div>
        </Card>
      </div>
    </main>
  );
}
