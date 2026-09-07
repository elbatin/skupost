import { createClient } from "@supabase/supabase-js";

export type AdminStats = {
  users: number;
  free: number;
  starter: number;
  pro: number;
  activeSubs: number;
  generations24h: number;
  generations7d: number;
  anonDemos24h: number;
  recentSubs: { email: string; plan: string; at: string }[];
};

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAdminStats(): Promise<AdminStats | null> {
  const supabase = admin();
  if (!supabase) return null;

  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { count: users } = await supabase.from("profiles").select("id", { count: "exact", head: true });
  const { count: free } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("plan", "free");
  const { count: starter } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("plan", "starter");
  const { count: pro } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("plan", "pro");
  const { count: activeSubs } = await supabase
    .from("subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("status", "active");
  const { count: generations24h } = await supabase
    .from("generations")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since24h);
  const { count: generations7d } = await supabase
    .from("generations")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since7d);
  const { count: anonDemos24h } = await supabase
    .from("anon_demos")
    .select("id", { count: "exact", head: true })
    .gte("created_at", since24h);

  const { data: recent, error: recentError } = await supabase
    .from("subscriptions")
    .select("plan, current_period_start, user_id")
    .eq("status", "active")
    .order("current_period_start", { ascending: false })
    .limit(5);
  if (recentError) {
    console.error("admin_stats_recent", recentError.message, recentError.code);
  }

  const userIds = [...new Set((recent ?? []).map((row) => row.user_id).filter(Boolean))];
  const emails = new Map<string, string>();
  if (userIds.length) {
    const { data: profiles } = await supabase.from("profiles").select("id, email").in("id", userIds);
    for (const profile of profiles ?? []) {
      emails.set(profile.id, profile.email ?? "");
    }
  }

  const recentSubs = (recent ?? []).map((row) => ({
    email: emails.get(row.user_id) || "unknown",
    plan: row.plan ?? "starter",
    at: row.current_period_start ?? "",
  }));

  return {
    users: users ?? 0,
    free: free ?? 0,
    starter: starter ?? 0,
    pro: pro ?? 0,
    activeSubs: activeSubs ?? 0,
    generations24h: generations24h ?? 0,
    generations7d: generations7d ?? 0,
    anonDemos24h: anonDemos24h ?? 0,
    recentSubs,
  };
}
