import { createClient } from "@supabase/supabase-js";
import type { GenerationOutput } from "@/lib/ai/schema";
import { createClient as createUserClient } from "@/lib/supabase/server";

export type PublicGeneration = {
  id: string;
  output: GenerationOutput;
  created_at: string;
  products: { title: string | null } | { title: string | null }[] | null;
};

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getPublicGeneration(id: string): Promise<PublicGeneration | null> {
  const supabase = serviceClient();
  if (!supabase) return null;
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

export async function getOwnGeneration(id: string): Promise<PublicGeneration | null> {
  const supabase = await createUserClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("generations")
    .select("id, output, created_at, products ( title )")
    .eq("id", id)
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return data as PublicGeneration;
}
