import { HomeDemo } from "@/app/HomeDemo";
import { Card } from "@/components/ui/Card";
import { PricingCards } from "@/components/PricingCards";
import { ShowcasePreview } from "@/components/ShowcasePreview";
import { UsageLine } from "@/components/UsageLine";
import { HOME_FAQ } from "@/lib/home-faq";

const softwareJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Skupost",
  description: "Paste a product link. Get a week of social posts.",
  url: "https://skupost.vercel.app",
  applicationCategory: "BusinessApplication",
  offers: {
    "@type": "Offer",
    price: "29",
    priceCurrency: "USD",
  },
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
    body: "Drop a public product page URL. Skupost reads the name, description, price, and brand.",
  },
  {
    title: "2. We generate 13 posts",
    body: "One run writes 3 Reels, 1 carousel, 5 Stories, 2 captions, and 2 ads. Text only.",
  },
  {
    title: "3. Copy or share",
    body: "Copy a card, or open the public page and send the link. Sign in to keep the run.",
  },
] as const;

export default function HomePage() {
  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-space-6 py-space-8">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
        <div className="mb-space-4 w-full text-center">
          <UsageLine />
        </div>
        <HomeDemo>
          <section className="mt-space-8 w-full">
            <ShowcasePreview />
          </section>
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
          </section>
        </HomeDemo>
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
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-space-4 px-space-6 py-space-8">
          <p className="font-heading text-h2 font-semibold">Text only. No images or video.</p>
          <p className="max-w-measure text-body">
            Refund in the first 7 days — email hello@skupost.com.
          </p>
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-3xl flex-col px-space-6 py-space-8">
        <section
          aria-labelledby="faq-heading"
          className="flex w-full flex-col items-center gap-space-5 text-center"
        >
          <h2 id="faq-heading" className="font-heading text-h2 font-semibold">
            Questions
          </h2>
          <div className="flex w-full flex-col gap-space-4 text-left">
            {HOME_FAQ.map((item) => (
              <Card key={item.question}>
                <h3 className="font-heading text-h3 font-semibold">{item.question}</h3>
                <p className="mt-space-2 text-body">{item.answer}</p>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
