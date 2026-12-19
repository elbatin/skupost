import { asBillingPlan, getUsageSummary, type BillingPlan } from "@/lib/billing/entitlement";
import {
  loadPolarCard,
  loadPolarSubscription,
  type PolarCard,
  type PolarSubscriptionSnapshot,
} from "@/lib/polar/billing";
import { createClient } from "@/lib/supabase/server";

export type SubscriptionRow = {
  polar_customer_id: string | null;
  polar_subscription_id: string | null;
  status: string | null;
  plan: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
};

export type SubscriptionView = {
  plan: BillingPlan;
  planLabel: "Free" | "Starter" | "Pro";
  statusKind: "free" | "active" | "past_due" | "canceled";
  statusLabel: string;
  periodLabel: string | null;
  accessNote: string | null;
  paymentLabel: string | null;
  usageLabel: string | null;
  canSubscribe: boolean;
  canUpgrade: boolean;
  canCancel: boolean;
  canUpdatePayment: boolean;
  polarCustomerId: string | null;
  polarSubscriptionId: string | null;
};

function planLabel(plan: BillingPlan): "Free" | "Starter" | "Pro" {
  if (plan === "pro") return "Pro";
  if (plan === "starter") return "Starter";
  return "Free";
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function cardLabel(card: PolarCard | null): string {
  if (card) {
    const brand = card.brand.charAt(0).toUpperCase() + card.brand.slice(1);
    return `${brand} •••• ${card.last4}`;
  }
  return "Card on file with Polar";
}

function stillInPeriod(periodEnd: string | null): boolean {
  if (!periodEnd) return false;
  const end = new Date(periodEnd);
  return !Number.isNaN(end.getTime()) && Date.now() < end.getTime();
}

export async function loadSubscriptionRow(): Promise<SubscriptionRow | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("subscriptions")
    .select(
      "polar_customer_id, polar_subscription_id, status, plan, current_period_start, current_period_end",
    )
    .eq("user_id", user.id)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data ?? null;
}

export async function getSubscriptionView(): Promise<SubscriptionView> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = user
    ? await supabase.from("profiles").select("plan").eq("id", user.id).maybeSingle()
    : { data: null };

  const plan = asBillingPlan(profile?.plan);
  const row = user ? await loadSubscriptionRow() : null;
  const usage = await getUsageSummary();

  const polar: PolarSubscriptionSnapshot | null =
    user && plan !== "free"
      ? await loadPolarSubscription({
          userId: user.id,
          customerId: row?.polar_customer_id,
          subscriptionId: row?.polar_subscription_id,
        })
      : null;

  const customerId = polar?.customerId ?? row?.polar_customer_id ?? null;
  const subscriptionId = polar?.id ?? row?.polar_subscription_id ?? null;
  const periodEnd = polar?.currentPeriodEnd ?? row?.current_period_end ?? null;
  const periodStart = polar?.currentPeriodStart ?? row?.current_period_start ?? null;
  const cancelAtPeriodEnd =
    polar?.cancelAtPeriodEnd === true ||
    (row?.status === "canceled" && stillInPeriod(periodEnd));
  const polarStatus = polar?.status ?? row?.status ?? null;

  let statusKind: SubscriptionView["statusKind"] = "free";
  if (plan !== "free") {
    if (polarStatus === "past_due") statusKind = "past_due";
    else if (cancelAtPeriodEnd || polarStatus === "canceled") statusKind = "canceled";
    else statusKind = "active";
  }

  const endLabel = formatDate(periodEnd);
  const startLabel = formatDate(periodStart);

  let statusLabel = "Free";
  if (statusKind === "active") statusLabel = "Active";
  if (statusKind === "past_due") statusLabel = "Past due";
  if (statusKind === "canceled") {
    statusLabel = endLabel ? `Canceled (ends ${endLabel})` : "Canceled";
  }

  let periodLabel: string | null = null;
  if (statusKind === "canceled" && endLabel) {
    periodLabel = `Access until ${endLabel}`;
  } else if (statusKind === "active" && endLabel) {
    periodLabel = `Renews on ${endLabel}`;
  } else if (statusKind === "past_due" && endLabel) {
    periodLabel = `Current period ends ${endLabel}`;
  } else if (startLabel && endLabel) {
    periodLabel = `${startLabel} – ${endLabel}`;
  }

  let accessNote: string | null = null;
  if (statusKind === "canceled" && endLabel) {
    accessNote = `You keep ${planLabel(plan)} until ${endLabel}. After that, the plan becomes Free.`;
  } else if (statusKind === "past_due") {
    accessNote = `Payment failed. Update the card to keep ${planLabel(plan)}.`;
  }

  const usageLabel =
    usage && usage.kind !== "inactive"
      ? `${usage.remaining} of ${usage.cap} generations left this period`
      : usage
        ? `${usage.remaining} of ${usage.cap} free generations left`
        : null;

  const paid = statusKind === "active" || statusKind === "past_due" || statusKind === "canceled";
  const card = paid && user
    ? await loadPolarCard({ userId: user.id, customerId })
    : null;

  return {
    plan,
    planLabel: planLabel(plan),
    statusKind,
    statusLabel,
    periodLabel,
    accessNote,
    paymentLabel: paid ? cardLabel(card) : null,
    usageLabel: plan === "free" || paid ? usageLabel : null,
    canSubscribe: plan === "free",
    canUpgrade: plan === "starter",
    canCancel: Boolean(subscriptionId) && (statusKind === "active" || statusKind === "past_due"),
    canUpdatePayment: paid,
    polarCustomerId: customerId,
    polarSubscriptionId: subscriptionId,
  };
}
