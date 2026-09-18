import { redirect } from "next/navigation";
import { GenerateForm } from "@/app/generate/GenerateForm";
import { PageShell } from "@/components/PageShell";
import { UsageLine } from "@/components/UsageLine";
import { createClient } from "@/lib/supabase/server";
import { getUserOrNull } from "@/lib/supabase/get-user";
import type { BrandTone } from "@/lib/ai/types";
import { OPEN_HAND_ENTRY_REASONS } from "@/lib/extract/hand-entry";

function publicProductUrl(raw: string | undefined): string {
  if (!raw) return "";
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    if (url.href.length > 2000) return "";
    return url.href;
  } catch {
    return "";
  }
}

const HAND_REASONS = new Set<string>([...OPEN_HAND_ENTRY_REASONS, "thin_listing", "hand_entry"]);

export default async function GeneratePage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; url?: string; reason?: string }>;
}) {
  const { paid, url, reason } = await searchParams;
  const user = await getUserOrNull();
  const supabase = await createClient();

  if (paid === "1" && user) {
    const { data: latest } = await supabase
      .from("generations")
      .select("id")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest?.id) redirect(`/p/${latest.id}`);
    const { count } = await supabase
      .from("generations")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if ((count ?? 0) > 0) redirect("/history");
    redirect("/generate");
  }

  let initialTone: BrandTone = "direct";
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("brand_tone")
      .eq("id", user.id)
      .maybeSingle();
    const tone = profile?.brand_tone;
    if (tone === "playful" || tone === "premium" || tone === "direct") {
      initialTone = tone;
    }
  }

  return (
    <PageShell>
      <div className="flex flex-col gap-space-3">
        <h1 className="font-heading text-h1 font-bold">Generate</h1>
      </div>
      <p className="max-w-measure text-body">
        Paste a product page — Amazon, Shopify, IKEA, Nike, Uniqlo, Allbirds, Apple, Target, and other open listings. We fill the name, description, price, brand, and image. If a shop blocks the read (Etsy, Wayfair, Adidas, Sephora, H&M, Gymshark, Hepsiburada), type the listing below.
      </p>
      <GenerateForm
        key={`${publicProductUrl(url)}:${reason && HAND_REASONS.has(reason) ? reason : ""}`}
        initialTone={initialTone}
        signedIn={Boolean(user)}
        usage={<UsageLine />}
        initialUrl={publicProductUrl(url)}
        initialReason={reason && HAND_REASONS.has(reason) ? reason : ""}
      />
    </PageShell>
  );
}
