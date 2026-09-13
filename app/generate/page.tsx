import { redirect } from "next/navigation";
import { GenerateForm } from "@/app/generate/GenerateForm";
import { UsageLine } from "@/components/UsageLine";
import { createClient } from "@/lib/supabase/server";
import { getUserOrNull } from "@/lib/supabase/get-user";
import type { BrandTone } from "@/lib/ai/types";

export default async function GeneratePage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string }>;
}) {
  const { paid } = await searchParams;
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
    <main className="mx-auto flex w-full min-w-0 max-w-3xl flex-1 flex-col gap-space-5 px-space-6 py-space-8">
      <div className="flex flex-col gap-space-3">
        <h1 className="font-heading text-h1 font-bold">Generate</h1>
        <UsageLine />
      </div>
      <p className="max-w-measure text-body">
        Paste a product link to fill the details, or enter them by hand.
      </p>
      <GenerateForm initialTone={initialTone} />
    </main>
  );
}
