import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function admin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function hashClientIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex");
}

export async function ipHasDemoInWindow(ipHash: string): Promise<boolean | null> {
  const supabase = admin();
  if (!supabase) return null;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("anon_demos")
    .select("id")
    .eq("ip_hash", ipHash)
    .gt("created_at", since)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("anon_demos_lookup", error.message, error.code);
    return null;
  }
  return Boolean(data);
}

export async function recordAnonDemo(input: {
  ipHash: string;
  generationId: string;
}): Promise<boolean> {
  const supabase = admin();
  if (!supabase) return false;
  const { error } = await supabase.from("anon_demos").insert({
    ip_hash: input.ipHash,
    generation_id: input.generationId,
  });
  if (error) {
    console.error("anon_demos_insert", error.message, error.code);
    return false;
  }
  return true;
}
