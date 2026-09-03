import { HomeDemo } from "@/app/HomeDemo";
import { createClient } from "@/lib/supabase/server";

const jsonLd = {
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

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-8 px-space-6 py-space-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomeDemo signedIn={Boolean(user)} />
    </main>
  );
}
