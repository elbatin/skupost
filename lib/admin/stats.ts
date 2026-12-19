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

export type AcquisitionRow = {
  source: string;
  campaign: string;
  demos: number;
  signups: number;
  paying: number;
  landingViews: number;
  sampleClicks: number;
  demoStarts: number;
  demoSuccesses: number;
  demoFails: number;
  demoAbandons: number;
  signupViews: number;
  signupDones: number;
  checkoutStarts: number;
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

export async function getAcquisition(): Promise<AcquisitionRow[] | null> {
  const supabase = admin();
  if (!supabase) return null;
  const funnel = await supabase.rpc("funnel_last_30_days");
  const { data, error } = await supabase.rpc("acquisition_last_30_days");
  if (error) {
    console.error("admin_acquisition", error.message, error.code);
    return null;
  }
  const funnelRows = Array.isArray(funnel.data) ? funnel.data : [];
  const funnelByKey = new Map<string, Record<string, unknown>>();
  for (const row of funnelRows) {
    const item = row as Record<string, unknown>;
    const source = typeof item.source === "string" && item.source ? item.source : "(direct)";
    const campaign = typeof item.campaign === "string" && item.campaign ? item.campaign : "(none)";
    funnelByKey.set(`${source}\u0000${campaign}`, item);
  }
  const rows = Array.isArray(data) ? data : [];
  const seen = new Set<string>();
  const mapped = rows.map((row) => {
    const item = row as Record<string, unknown>;
    const count = (key: string) => {
      const value = item[key];
      const parsed = typeof value === "number" ? value : Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    const source = typeof item.source === "string" && item.source ? item.source : "(direct)";
    const campaign = typeof item.campaign === "string" && item.campaign ? item.campaign : "(none)";
    seen.add(`${source}\u0000${campaign}`);
    const extra = funnelByKey.get(`${source}\u0000${campaign}`) ?? {};
    const funnelCount = (key: string) => {
      const value = extra[key];
      const parsed = typeof value === "number" ? value : Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return {
      source,
      campaign,
      demos: count("demos"),
      signups: count("signups"),
      paying: count("paying"),
      landingViews: funnelCount("landing_views"),
      sampleClicks: funnelCount("sample_demo_clicks"),
      demoStarts: funnelCount("demo_starts"),
      demoSuccesses: funnelCount("demo_successes"),
      demoFails: funnelCount("demo_fails"),
      demoAbandons: funnelCount("demo_abandons"),
      signupViews: funnelCount("signup_views"),
      signupDones: funnelCount("signup_dones"),
      checkoutStarts: funnelCount("checkout_starts"),
    };
  });
  for (const [key, extra] of funnelByKey) {
    if (seen.has(key)) continue;
    const [source, campaign] = key.split("\u0000");
    const funnelCount = (field: string) => {
      const value = extra[field];
      const parsed = typeof value === "number" ? value : Number(value);
      return Number.isFinite(parsed) ? parsed : 0;
    };
    mapped.push({
      source: source ?? "(direct)",
      campaign: campaign ?? "(none)",
      demos: 0,
      signups: 0,
      paying: 0,
      landingViews: funnelCount("landing_views"),
      sampleClicks: funnelCount("sample_demo_clicks"),
      demoStarts: funnelCount("demo_starts"),
      demoSuccesses: funnelCount("demo_successes"),
      demoFails: funnelCount("demo_fails"),
      demoAbandons: funnelCount("demo_abandons"),
      signupViews: funnelCount("signup_views"),
      signupDones: funnelCount("signup_dones"),
      checkoutStarts: funnelCount("checkout_starts"),
    });
  }
  return mapped;
}
