import { Polar } from "@polar-sh/sdk";
import { polarClient } from "@/lib/polar/client";
import { polarEnv, polarMode, type PolarMode } from "@/lib/polar/env";
import { createClient } from "@/lib/supabase/server";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";

function portalUnavailable(status = 502) {
  return Response.json(
    {
      error: {
        code: "portal_unavailable",
        message: "Open Polar to manage the plan.",
      },
    },
    { status },
  );
}

type SessionResult = { customerPortalUrl?: string; customer_portal_url?: string };

function sessionUrl(session: SessionResult | null | undefined): string | null {
  const url = session?.customerPortalUrl ?? session?.customer_portal_url;
  return typeof url === "string" && url.trim() ? url : null;
}

async function openSession(
  polar: Polar,
  userId: string,
  email: string | undefined,
  customerId: string | undefined,
): Promise<string | null> {
  try {
    const byExternal = await polar.customerSessions.create({
      externalCustomerId: userId,
    });
    const fromExternal = sessionUrl(byExternal);
    if (fromExternal) return fromExternal;
  } catch {
    // Fall through.
  }

  if (customerId) {
    try {
      const byId = await polar.customerSessions.create({ customerId });
      const fromId = sessionUrl(byId);
      if (fromId) return fromId;
    } catch {
      // Fall through.
    }
  }

  if (email) {
    try {
      const listed = (await polar.customers.list({ email, limit: 1 })) as {
        result?: { items?: Array<{ id?: string }> };
        items?: Array<{ id?: string }>;
      };
      const first = listed.result?.items?.[0] ?? listed.items?.[0];
      const foundId = first?.id;
      if (foundId) {
        const byEmail = await polar.customerSessions.create({ customerId: foundId });
        const fromEmail = sessionUrl(byEmail);
        if (fromEmail) return fromEmail;
      }
    } catch {
      // Fall through.
    }
  }

  return null;
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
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
  const modes: PolarMode[] =
    polarMode() === "production" ? ["production", "sandbox"] : ["sandbox", "production"];

  for (const mode of modes) {
    const polar = polarClient(mode);
    if (!polar) continue;
    const url = await openSession(polar, user.id, user.email ?? undefined, customerId);
    if (url) return Response.json({ url });
  }

  if (!polarEnv.accessToken) return portalUnavailable();
  return portalUnavailable(404);
}
