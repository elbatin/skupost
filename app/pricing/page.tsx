import { PricingCards } from "@/components/PricingCards";

export default function PricingPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-8 px-space-6 py-space-8">
      <div>
        <h1 className="font-heading text-h1 font-bold">Pricing</h1>
        <p className="mt-space-3 max-w-measure text-body">
          Choose a plan when you are ready to generate more posts.
        </p>
      </div>
      <PricingCards />
    </main>
  );
}
