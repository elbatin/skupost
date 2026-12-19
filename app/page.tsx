import Link from "next/link";
import dynamic from "next/dynamic";
import { Card } from "@/components/ui/Card";
import { HOME_FAQ } from "@/lib/home-faq";
import { configuredSiteOrigin } from "@/lib/http/site-url";
import {
  LAUNCH_DISCOUNT_CODE,
  LIST_PRICE_PRO,
  LIST_PRICE_STARTER,
  launchThenList,
} from "@/lib/polar/launch-offer";

const HomeDemo = dynamic(() => import("@/app/HomeDemo").then((mod) => mod.HomeDemo));
const PricingCards = dynamic(() =>
  import("@/components/PricingCards").then((mod) => mod.PricingCards),
);
const ShowcasePreview = dynamic(() =>
  import("@/components/ShowcasePreview").then((mod) => mod.ShowcasePreview),
);

const siteUrl = configuredSiteOrigin() ?? "https://www.skupost.com";

export const revalidate = 3600;

const softwareJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Skupost",
  description: "Paste a product link. Get a week of social posts.",
  url: siteUrl,
  applicationCategory: "BusinessApplication",
  offers: [
    {
      "@type": "Offer",
      name: "Starter",
      price: LIST_PRICE_STARTER,
      priceCurrency: "USD",
      description: `${LAUNCH_DISCOUNT_CODE}: ${launchThenList(LIST_PRICE_STARTER)}`,
    },
    {
      "@type": "Offer",
      name: "Pro",
      price: LIST_PRICE_PRO,
      priceCurrency: "USD",
      description: `${LAUNCH_DISCOUNT_CODE}: ${launchThenList(LIST_PRICE_PRO)}`,
    },
  ],
};

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOME_FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

const HOW_IT_WORKS = [
  {
    title: "1. Paste a link",
    body: "Drop a public product page URL. Skupost reads the name, description, price, brand, and image from Amazon, Shopify, IKEA, Nike, Uniqlo, Allbirds, Apple, and other open listings.",
  },
  {
    title: "2. We generate 13 posts",
    body: "One run writes 3 Reels, 1 carousel, 5 Stories, 2 captions, and 2 ads. Text only.",
  },
  {
    title: "3. Copy or share",
    body: "Copy for Reels, Stories, Instagram, TikTok, or ads.",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col px-space-6 py-space-8">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
        <HomeDemo>
          <section className="mt-space-8 w-full">
            <ShowcasePreview />
          </section>
        </HomeDemo>
        <section
          aria-labelledby="how-heading"
          className="mt-space-8 flex w-full flex-col items-center gap-space-5 text-center"
        >
          <h2 id="how-heading" className="font-heading text-h2 font-semibold">
            How it works
          </h2>
          <div className="flex w-full flex-col gap-space-4 text-left">
            {HOW_IT_WORKS.map((step) => (
              <Card key={step.title}>
                <h3 className="font-heading text-h3 font-semibold">{step.title}</h3>
                <p className="mt-space-2 text-body">{step.body}</p>
              </Card>
            ))}
          </div>
          <p className="text-small">
            <Link href="/generate" className="underline">
              Full editor
            </Link>
            {" — "}
            more writing styles and hand-entered details.
          </p>
        </section>
        <section
          aria-labelledby="pricing-heading"
          className="mt-space-8 flex w-full flex-col items-center gap-space-5 text-center"
        >
          <h2 id="pricing-heading" className="font-heading text-h2 font-semibold">
            Pricing
          </h2>
          <PricingCards />
        </section>
      </main>
      <section className="w-full bg-ink text-paper">
        <div
          aria-labelledby="faq-heading"
          className="mx-auto flex w-full max-w-3xl flex-col items-center px-space-6 py-space-8 text-center"
        >
          <p className="max-w-measure text-small text-paper/80">
            Text only — you still shoot the product. Refund in the first 7 days — email hello@skupost.com.
          </p>
          <p className="mt-space-6 font-mono text-mono-label uppercase tracking-[0.12em] text-paper/70">FAQ</p>
          <h2 id="faq-heading" className="mt-space-3 font-heading text-h1 font-bold">
            Questions
          </h2>
          <p className="mt-space-3 max-w-measure text-small text-paper/80">
            How Skupost works, what it writes, and what it costs.
          </p>
          <ol className="mt-space-8 flex w-full flex-col gap-space-6 text-left">
            {HOME_FAQ.map((item, index) => (
              <li key={item.question} className="flex gap-space-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper/10 font-mono text-mono-label">
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-heading text-h3 font-semibold">{item.question}</h3>
                  <p className="mt-space-2 text-body text-paper/80">{item.answer}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
