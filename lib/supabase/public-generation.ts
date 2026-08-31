import { createClient } from "@supabase/supabase-js";
import type { GenerationOutput } from "@/lib/ai/schema";

export type PublicGeneration = {
  id: string;
  output: GenerationOutput;
  created_at: string;
  products: { title: string | null } | { title: string | null }[] | null;
};

export async function getPublicGeneration(id: string): Promise<PublicGeneration | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await supabase
    .from("generations")
    .select("id, output, created_at, products ( title )")
    .eq("id", id)
    .eq("is_public", true)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return data as PublicGeneration;
}
