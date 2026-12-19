import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { asBillingPlan } from "@/lib/billing/entitlement";
import { polarAdmin } from "@/lib/polar/admin";
import {
  cancelPolarSubscriptionAtPeriodEnd,
  loadPolarSubscription,
  localStatusFromPolar,
} from "@/lib/polar/billing";
import { polarEnv } from "@/lib/polar/env";
import { createClient } from "@/lib/supabase/server";

function cancelFailed(status = 502) {
  return Response.json(
    {
      error: {
        code: "cancel_failed",
        message: "The subscription could not be canceled. Try again in a minute.",
      },
    },
    { status },
  );
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json(
      { error: { code: "unauthorized", message: "Sign in to cancel the subscription." } },
      { status: 401 },
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan")
    .eq("id", user.id)
    .maybeSingle();
  const plan = asBillingPlan(profile?.plan);
  if (plan === "free") {
    return Response.json(
      { error: { code: "no_subscription", message: "There is no paid plan to cancel." } },
      { status: 409 },
    );
  }

  const { data: row } = await supabase
    .from("subscriptions")
    .select("id, polar_customer_id, polar_subscription_id, status, current_period_end")
    .eq("user_id", user.id)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  const polar = await loadPolarSubscription({
    userId: user.id,
    customerId: row?.polar_customer_id,
    subscriptionId: row?.polar_subscription_id,
  });
  const subscriptionId = polar?.id ?? row?.polar_subscription_id?.trim();
  if (!subscriptionId) {
    return Response.json(
      { error: { code: "no_subscription", message: "There is no paid plan to cancel." } },
      { status: 409 },
    );
  }

  if (
    polar?.cancelAtPeriodEnd ||
    (row?.status === "canceled" &&
      row.current_period_end &&
      Date.now() < new Date(row.current_period_end).getTime())
  ) {
    return Response.json({
      ok: true,
      alreadyCanceled: true,
      currentPeriodEnd: polar?.currentPeriodEnd ?? row?.current_period_end ?? null,
    });
  }

  if (!polarEnv.accessToken && !polarEnv.productionAccessToken && !polarEnv.sandboxAccessToken) {
    return cancelFailed();
  }

  let snapshot;
  try {
    snapshot = await cancelPolarSubscriptionAtPeriodEnd(subscriptionId);
  } catch {
    return cancelFailed();
  }

  const admin = polarAdmin();
  const localStatus = localStatusFromPolar(snapshot.status, snapshot.cancelAtPeriodEnd);
  const patch = {
    user_id: user.id,
    polar_customer_id: snapshot.customerId,
    polar_subscription_id: snapshot.id,
    status: localStatus,
    current_period_start: snapshot.currentPeriodStart,
    current_period_end: snapshot.currentPeriodEnd,
  };

  if (admin) {
    if (row?.id) {
      await admin.from("subscriptions").update(patch).eq("id", row.id);
    } else {
      await admin.from("subscriptions").insert(patch);
    }
  }

  return Response.json({
    ok: true,
    currentPeriodEnd: snapshot.currentPeriodEnd,
  });
}
