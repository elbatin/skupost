import { createCustomerPortalUrl } from "@/lib/polar/billing";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { publicSiteOrigin } from "@/lib/http/site-url";
import { polarEnv } from "@/lib/polar/env";
import { createClient } from "@/lib/supabase/server";

function portalUnavailable(status = 502) {
  return Response.json(
    {
      error: {
        code: "portal_unavailable",
        message: "Polar could not open a card update page right now. Try again in a minute.",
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
      { error: { code: "unauthorized", message: "Sign in to update the card." } },
      { status: 401 },
    );
  }

  const { data: sub } = await supabase
    .from("subscriptions")
    .select("polar_customer_id, polar_subscription_id")
    .eq("user_id", user.id)
    .order("current_period_end", { ascending: false })
    .limit(1)
    .maybeSingle();

  const url = await createCustomerPortalUrl({
    userId: user.id,
    email: user.email ?? undefined,
    customerId: sub?.polar_customer_id,
    subscriptionId: sub?.polar_subscription_id,
    returnUrl: `${publicSiteOrigin(request)}/settings`,
  });

  if (url) return Response.json({ url });
  if (!polarEnv.accessToken && !polarEnv.productionAccessToken && !polarEnv.sandboxAccessToken) {
    return portalUnavailable();
  }
  return portalUnavailable(404);
}
