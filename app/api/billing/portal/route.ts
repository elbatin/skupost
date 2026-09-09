import { polarClient } from "@/lib/polar/client";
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

  const polar = polarClient();
  if (!polar) {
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

  try {
    const session = await polar.customerSessions.create({ customerId });
    const url =
      session.customerPortalUrl ??
      (session as { customer_portal_url?: string }).customer_portal_url;
    if (!url) {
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
