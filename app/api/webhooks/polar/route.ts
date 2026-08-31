import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { polarEnv } from "@/lib/polar/env";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";

export async function POST(request: Request) {
  const secret = polarEnv.webhookSecret;
  if (!secret) return new Response(null, { status: 401 });

  const body = await request.text();
  const headers = Object.fromEntries(request.headers);
  let event: { id?: string; type: string; data?: unknown };
  try {
    event = validateEvent(body, headers, secret) as {
      id?: string;
      type: string;
      data?: unknown;
    };
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      return new Response(null, { status: 401 });
    }
    return new Response(null, { status: 401 });
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
