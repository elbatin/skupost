import { planForProductId } from "@/lib/polar/env";
import { polarAdmin } from "@/lib/polar/admin";

type PolarSubscription = {
  id?: string;
  status?: string;
  customerId?: string;
  customer_id?: string;
  productId?: string;
  product_id?: string;
  cancelAtPeriodEnd?: boolean;
  currentPeriodStart?: string | Date | null;
  current_period_start?: string | Date | null;
  currentPeriodEnd?: string | Date | null;
  current_period_end?: string | Date | null;
  customer?: {
    id?: string;
    externalId?: string | null;
    external_id?: string | null;
  } | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function ts(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.trim()) return value;
  return null;
}

function flag(value: unknown): boolean {
  return value === true;
}

function subscriptionFromEvent(event: { type: string; data?: unknown }): PolarSubscription {
  const data = asRecord(event.data) ?? {};
  const nested = asRecord(data.subscription) ?? data;
  const customer = asRecord(nested.customer);
  return {
    id: str(nested.id),
    status: str(nested.status),
    customerId: str(nested.customerId) ?? str(nested.customer_id) ?? str(customer?.id),
    productId: str(nested.productId) ?? str(nested.product_id),
    currentPeriodStart: (nested.currentPeriodStart ??
      nested.current_period_start ??
      null) as string | Date | null,
    currentPeriodEnd: (nested.currentPeriodEnd ??
      nested.current_period_end ??
      null) as string | Date | null,
    cancelAtPeriodEnd: flag(nested.cancelAtPeriodEnd ?? nested.cancel_at_period_end),
    customer: customer
      ? {
          id: str(customer.id),
          externalId: str(customer.externalId) ?? str(customer.external_id) ?? null,
        }
      : null,
  };
}

async function resolveUserId(
  admin: NonNullable<ReturnType<typeof polarAdmin>>,
  sub: PolarSubscription,
): Promise<string | null> {
  const external = sub.customer?.externalId;
  if (external) return external;
  const polarCustomerId = sub.customerId ?? sub.customer?.id;
  if (!polarCustomerId) return null;
  const { data } = await admin
    .from("subscriptions")
    .select("user_id")
    .eq("polar_customer_id", polarCustomerId)
    .maybeSingle();
  return data?.user_id ?? null;
}

export async function handlePolarEvent(event: { id?: string; type: string; data?: unknown }): Promise<void> {
  const known = new Set([
    "subscription.created",
    "subscription.updated",
    "subscription.canceled",
    "subscription.uncanceled",
    "subscription.revoked",
  ]);
  if (!known.has(event.type)) return;

  const eventId = event.id;
  if (!eventId) return;

  const admin = polarAdmin();
  if (!admin) return;

  const { error: lockError } = await admin.from("polar_events").insert({ id: eventId });
  if (lockError) return;

  const sub = subscriptionFromEvent(event);
  const polarSubId = sub.id;
  if (!polarSubId) return;

  const userId = await resolveUserId(admin, sub);
  const polarCustomerId = sub.customerId ?? sub.customer?.id ?? null;
  const periodStart = ts(sub.currentPeriodStart);
  const periodEnd = ts(sub.currentPeriodEnd);
  const plan = planForProductId(sub.productId);

  if (
    event.type === "subscription.created" ||
    event.type === "subscription.updated" ||
    event.type === "subscription.uncanceled"
  ) {
    const status =
      sub.status === "past_due"
        ? "past_due"
        : sub.cancelAtPeriodEnd || sub.status === "canceled"
          ? "canceled"
          : "active";
    if (userId) {
      const { data: existing } = await admin
        .from("subscriptions")
        .select("id")
        .eq("polar_subscription_id", polarSubId)
        .maybeSingle();
      const row = {
        user_id: userId,
        polar_customer_id: polarCustomerId,
        polar_subscription_id: polarSubId,
        status,
        plan: plan ?? undefined,
        current_period_start: periodStart,
        current_period_end: periodEnd,
      };
      if (existing) {
        await admin.from("subscriptions").update(row).eq("id", existing.id);
      } else {
        await admin.from("subscriptions").insert(row);
      }
      if (sub.status === "active" && plan) {
        await admin.from("profiles").update({ plan }).eq("id", userId);
      }
    }
    return;
  }

  if (event.type === "subscription.canceled") {
    await admin
      .from("subscriptions")
      .update({
        status: "canceled",
        current_period_end: periodEnd,
        current_period_start: periodStart,
      })
      .eq("polar_subscription_id", polarSubId);
    return;
  }

  if (event.type === "subscription.revoked" && userId) {
    await admin.from("profiles").update({ plan: "free" }).eq("id", userId);
    await admin
      .from("subscriptions")
      .update({ status: "canceled" })
      .eq("polar_subscription_id", polarSubId);
  }
}
