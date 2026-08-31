import { polarClient } from "@/lib/polar/client";
import { polarEnv, productIdForPlan } from "@/lib/polar/env";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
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

  const productId = productIdForPlan(plan);
  const polar = polarClient();
  if (!polar || !productId || !polarEnv.accessToken) {
    return Response.json(
      {
        error: {
          code: "checkout_failed",
          message: "Checkout could not start. Try Subscribe again in a minute.",
        },
      },
      { status: 502 },
    );
  }

  const origin = new URL(request.url).origin;
  try {
    const checkout = await polar.checkouts.create({
      products: [productId],
      customerEmail: user.email,
      externalCustomerId: user.id,
      successUrl: `${origin}/generate`,
    });
    if (!checkout.url) {
      return Response.json(
        {
          error: {
            code: "checkout_failed",
            message: "Checkout could not start. Try Subscribe again in a minute.",
          },
        },
        { status: 502 },
      );
    }
    return Response.json({ url: checkout.url });
  } catch {
    return Response.json(
      {
        error: {
          code: "checkout_failed",
          message: "Checkout could not start. Try Subscribe again in a minute.",
        },
      },
      { status: 502 },
    );
  }
}
