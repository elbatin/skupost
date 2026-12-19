import { redirect } from "next/navigation";
import { SettingsForm } from "@/app/settings/SettingsForm";
import { PageShell } from "@/components/PageShell";
import { getSubscriptionView } from "@/lib/billing/subscription";
import { createClient } from "@/lib/supabase/server";
import type { BrandTone } from "@/lib/ai/types";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/settings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, brand_tone")
    .eq("id", user.id)
    .maybeSingle();

  const subscription = await getSubscriptionView();

  const tone = (profile?.brand_tone ?? "direct") as BrandTone;
  const safeTone: BrandTone =
    tone === "playful" || tone === "premium" ? tone : "direct";

  return (
    <PageShell>
      <h1 className="font-heading text-h1 font-bold">Settings</h1>
      <p className="max-w-measure text-small">
        Account, plan, and the default writing style used on Generate (not audio).
      </p>
      <SettingsForm
        email={profile?.email ?? user.email ?? ""}
        initialTone={safeTone}
        subscription={subscription}
      />
    </PageShell>
  );
}
