import { polarEnv, polarMode } from "@/lib/polar/env";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json(
      { error: { code: "unauthorized", message: "Sign in to manage the plan." } },
      { status: 401 },
    );
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("polar_customer_id")
    .eq("user_id", user.id)
    .not("polar_customer_id", "is", null)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  const customerId = sub?.polar_customer_id?.trim();
  if (!customerId) {
    return Response.json(
      {
        error: {
          code: "portal_unavailable",
          message: "Open Polar to manage the plan. No customer is linked to this account yet.",
        },
      },
      { status: 404 },
    );
  }

  const token = polarEnv.accessToken;
  if (!token) {
    return Response.json(
      {
        error: {
          code: "portal_unavailable",
          message: "Open Polar to manage the plan.",
        },
      },
      { status: 502 },
    );
  }

  const host =
    polarMode() === "production" ? "https://api.polar.sh" : "https://sandbox-api.polar.sh";

  try {
    const response = await fetch(`${host}/v1/customer-sessions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ customer_id: customerId }),
    });
    const payload = (await response.json()) as {
      customer_portal_url?: string;
      customerPortalUrl?: string;
    };
    const url = payload.customer_portal_url ?? payload.customerPortalUrl;
    if (!response.ok || !url) {
      return Response.json(
        {
          error: {
            code: "portal_unavailable",
            message: "Open Polar to manage the plan.",
          },
        },
        { status: 502 },
      );
    }
    return Response.json({ url });
  } catch {
    return Response.json(
      {
        error: {
          code: "portal_unavailable",
          message: "Open Polar to manage the plan.",
        },
      },
      { status: 502 },
    );
  }
}
