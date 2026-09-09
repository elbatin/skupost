import { redirect } from "next/navigation";
import { SettingsForm } from "@/app/settings/SettingsForm";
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
    .select("email, plan, brand_tone")
    .eq("id", user.id)
    .maybeSingle();

  const tone = (profile?.brand_tone ?? "direct") as BrandTone;
  const safeTone: BrandTone =
    tone === "playful" || tone === "premium" ? tone : "direct";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">Settings</h1>
      <p className="max-w-measure text-small">
        Default voice is used on Generate. Change it here, then Save voice.
      </p>
      <SettingsForm
        email={profile?.email ?? user.email ?? ""}
        plan={profile?.plan ?? "free"}
        initialTone={safeTone}
      />
    </main>
  );
}
