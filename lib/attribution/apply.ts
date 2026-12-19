import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ACQUISITION_MAX_AGE, parseTouch } from "@/lib/attribution/touch";

function admin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function applySignupAttribution(
  userId: string,
  cookieValue: string | undefined,
): Promise<void> {
  const touch = parseTouch(cookieValue);
  if (!touch) return;
  const supabase = admin();
  if (!supabase) return;
  const since = new Date(Date.now() - ACQUISITION_MAX_AGE * 1000).toISOString();
  const { error } = await supabase
    .from("profiles")
    .update({
      signup_source: touch.source,
      signup_campaign: touch.campaign,
      signup_referrer: touch.referrer,
    })
    .eq("id", userId)
    .is("signup_source", null)
    .is("signup_campaign", null)
    .is("signup_referrer", null)
    .gte("created_at", since);
  if (error) {
    console.error("signup_attribution", error.message, error.code);
  }
}
