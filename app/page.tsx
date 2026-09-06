import { HomeDemo } from "@/app/HomeDemo";
import { Card } from "@/components/ui/Card";
import { PricingCards } from "@/components/PricingCards";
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

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-space-6 py-space-8">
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
      <HomeDemo />
      <section
        aria-labelledby="pricing-heading"
        className="mt-space-8 flex w-full flex-col items-center gap-space-5 text-center"
      >
        <h2 id="pricing-heading" className="font-heading text-h2 font-semibold">
          Pricing
        </h2>
        <PricingCards />
      </section>
      <section
        aria-labelledby="faq-heading"
        className="mt-space-8 flex w-full flex-col items-center gap-space-5 text-center"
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
    </main>
  );
}
