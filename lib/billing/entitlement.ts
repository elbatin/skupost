import type { LimitKind } from "@/lib/ai/types";
import { polarAdmin } from "@/lib/polar/admin";
import { createClient } from "@/lib/supabase/server";

export type { LimitKind };

const STARTER_CAP = 30;
const PRO_CAP = 150;

function periodStart(sub: {
  current_period_start: string | null;
  current_period_end: string | null;
}): Date {
  if (sub.current_period_start) return new Date(sub.current_period_start);
  if (sub.current_period_end) {
    const end = new Date(sub.current_period_end);
    end.setUTCMonth(end.getUTCMonth() - 1);
    return end;
  }
  const fallback = new Date();
  fallback.setUTCMonth(fallback.getUTCMonth() - 1);
  return fallback;
}

function paidAccess(
  status: string | null,
  periodEnd: string | null,
): boolean {
  if (status === "active" || status === "past_due") return true;
  if (status === "canceled" && periodEnd && Date.now() < new Date(periodEnd).getTime()) {
    return true;
  }
  return false;
}

export async function assertCanGenerate(): Promise<
  { ok: true; userId: string | null; plan: string } | { ok: false; kind: LimitKind }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: true, userId: null, plan: "anon" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, free_generations_used")
    .eq("id", user.id)
    .maybeSingle();

  const plan = profile?.plan ?? "free";
  if (plan === "free") {
    if ((profile?.free_generations_used ?? 0) >= 3) return { ok: false, kind: "free" };
    return { ok: true, userId: user.id, plan: "free" };
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("status, current_period_start, current_period_end, plan")
    .eq("user_id", user.id)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!paidAccess(sub?.status ?? null, sub?.current_period_end ?? null)) {
    return { ok: false, kind: "inactive" };
  }

  const start = periodStart({
    current_period_start: sub?.current_period_start ?? null,
    current_period_end: sub?.current_period_end ?? null,
  });
  const { count } = await supabase
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", start.toISOString());

  const cap = plan === "pro" ? PRO_CAP : STARTER_CAP;
  if ((count ?? 0) >= cap) {
    return { ok: false, kind: plan === "pro" ? "pro" : "starter" };
  }
  return { ok: true, userId: user.id, plan };
}

export type BillingPlan = "free" | "starter" | "pro";

export function asBillingPlan(value: string | null | undefined): BillingPlan {
  if (value === "starter" || value === "pro") return value;
  return "free";
}

export async function getBillingPlan(): Promise<{ signedIn: boolean; plan: BillingPlan }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { signedIn: false, plan: "free" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();

  return { signedIn: true, plan: asBillingPlan(profile?.plan) };
}

export type UsageSummary = {
  used: number;
  cap: number;
  remaining: number;
  kind: "free" | "starter" | "pro" | "inactive";
};

export async function getUsageSummary(): Promise<UsageSummary | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, free_generations_used")
    .eq("id", user.id)
    .maybeSingle();

  const plan = profile?.plan ?? "free";
  const freeUsed = profile?.free_generations_used ?? 0;

  if (plan === "free") {
    return { used: freeUsed, cap: 3, remaining: Math.max(0, 3 - freeUsed), kind: "free" };
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("status, current_period_start, current_period_end, plan")
    .eq("user_id", user.id)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!paidAccess(sub?.status ?? null, sub?.current_period_end ?? null)) {
    return {
      used: freeUsed,
      cap: 3,
      remaining: Math.max(0, 3 - freeUsed),
      kind: "inactive",
    };
  }

  const start = periodStart({
    current_period_start: sub?.current_period_start ?? null,
    current_period_end: sub?.current_period_end ?? null,
  });
  const { count } = await supabase
    .from("generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", start.toISOString());

  const used = count ?? 0;
  const cap = plan === "pro" ? PRO_CAP : STARTER_CAP;
  return {
    used,
    cap,
    remaining: Math.max(0, cap - used),
    kind: plan === "pro" ? "pro" : "starter",
  };
}

export async function bumpFreeGeneration(userId: string): Promise<void> {
  const admin = polarAdmin();
  if (!admin) return;
  const { data } = await admin
    .from("profiles")
    .select("free_generations_used, plan")
    .eq("id", userId)
    .maybeSingle();
  if (!data || data.plan !== "free") return;
  await admin
    .from("profiles")
    .update({ free_generations_used: (data.free_generations_used ?? 0) + 1 })
    .eq("id", userId);
}
