import { polarClient } from "@/lib/polar/client";
import { polarEnv, productIdForPlan } from "@/lib/polar/env";
import {
  launchDiscountId,
  withLaunchDiscountCode,
} from "@/lib/polar/launch-discount";
import { getBillingPlan } from "@/lib/billing/entitlement";
import { createClient } from "@/lib/supabase/server";
import { captureRouteError } from "@/lib/sentry";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { publicSiteOrigin } from "@/lib/http/site-url";

const UPGRADE_FAILED_MESSAGE =
  "Couldn't open the upgrade. Email hello@skupost.com and we'll switch your plan.";

function checkoutFailed(
  extra?: Record<string, unknown>,
  cause?: unknown,
  upgrading = false,
) {
  captureRouteError(upgrading ? "upgrade_failed" : "checkout_failed", extra, cause);
  return Response.json(
    {
      error: {
        code: upgrading ? "upgrade_failed" : "checkout_failed",
        message: upgrading
          ? UPGRADE_FAILED_MESSAGE
          : "Checkout could not start. Try Subscribe again in a minute.",
      },
    },
    { status: 502 },
  );
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return Response.json(
      { error: { code: "unauthorized", message: "Sign in to subscribe, then try again." } },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_plan", message: "Choose Starter or Pro, then try Subscribe again." } },
      { status: 400 },
    );
  }
  const plan =
    body && typeof body === "object" && "plan" in body ? (body as { plan?: unknown }).plan : undefined;
  if (plan !== "starter" && plan !== "pro") {
    return Response.json(
      { error: { code: "invalid_plan", message: "Choose Starter or Pro, then try Subscribe again." } },
      { status: 400 },
    );
  }

  const { plan: current } = await getBillingPlan();
  if (current === plan || (current === "pro" && plan === "starter")) {
    return Response.json(
      {
        error: {
          code: "already_on_plan",
          message:
            current === "pro"
              ? "You are already on Pro, the highest plan."
              : "You are already on this plan.",
        },
      },
      { status: 409 },
    );
  }

  const upgrading = current === "starter" && plan === "pro";

  const productId = productIdForPlan(plan);
  const polar = polarClient();
  if (!polar || !productId || !polarEnv.accessToken) {
    return checkoutFailed({ reason: "polar_not_configured", plan, current }, undefined, upgrading);
  }

  const origin = publicSiteOrigin(request);
  const discountId = await launchDiscountId(polar);
  const base = {
    products: [productId],
    customerEmail: user.email,
    externalCustomerId: user.id,
    successUrl: `${origin}/generate?paid=1`,
    allowDiscountCodes: true,
  };
  try {
    let applied = false;
    let checkout;
    if (discountId) {
      try {
        checkout = await polar.checkouts.create({ ...base, discountId });
        applied = true;
      } catch (discountError) {
        if (upgrading) {
          captureRouteError(
            "upgrade_failed",
            { reason: "discount_checkout_rejected", plan, current },
            discountError,
          );
        }
        checkout = await polar.checkouts.create(base);
      }
    } else {
      checkout = await polar.checkouts.create(base);
    }
    if (!checkout.url) {
      return checkoutFailed({ reason: "missing_checkout_url", plan, current }, undefined, upgrading);
    }
    const url = applied ? checkout.url : withLaunchDiscountCode(checkout.url);
    return Response.json({ url });
  } catch (error) {
    return checkoutFailed({ reason: "polar_checkout_throw", plan, current }, error, upgrading);
  }
}
