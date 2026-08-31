import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { polarEnv } from "@/lib/polar/env";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";

function webhookHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const name of ["webhook-id", "webhook-timestamp", "webhook-signature"]) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}

export async function POST(request: Request) {
  const secret = polarEnv.webhookSecret;
  if (!secret) return new Response(null, { status: 401 });

  const body = await request.text();
  const headers = webhookHeaders(request);
  console.info("polar_webhook_probe", {
    bodyLength: body.length,
    webhookId: Boolean(request.headers.get("webhook-id")),
    webhookTimestamp: Boolean(request.headers.get("webhook-timestamp")),
    webhookSignature: Boolean(request.headers.get("webhook-signature")),
    secretPresent: Boolean(secret),
    polarMode: polarEnv.mode,
  });
  if (!headers["webhook-id"] || !headers["webhook-timestamp"] || !headers["webhook-signature"]) {
    return new Response(null, { status: 401 });
  }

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
