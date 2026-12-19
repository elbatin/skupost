import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { polarEnv } from "@/lib/polar/env";
import { captureRouteError } from "@/lib/sentry";

function polarSignedHeaders(request: Request): Record<string, string> {
  const raw = request.headers.get("webhook-signature") ?? "";
  const tokens = raw.split(/[\s,]+/).filter(Boolean);
  const signatures: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === "v1" && tokens[i + 1]) {
      signatures.push(`v1,${tokens[i + 1]}`);
      i += 1;
      continue;
    }
    if (token.startsWith("v1,")) signatures.push(token);
  }
  return {
    "webhook-id": request.headers.get("webhook-id")?.trim() ?? "",
    "webhook-timestamp": request.headers.get("webhook-timestamp")?.trim() ?? "",
    "webhook-signature": signatures.join(" ") || raw.trim(),
  };
}

export async function POST(request: Request) {
  // Signature-verified Polar webhook — do not apply cookie CSRF / Origin checks.
  const secret = polarEnv.webhookSecret;
  if (!secret) {
    captureRouteError("E1", { reason: "missing_webhook_secret" });
    return Response.json({ code: "E1" }, { status: 401 });
  }

  const body = Buffer.from(await request.arrayBuffer());
  let event: { id?: string; type: string; data?: unknown };
  try {
    event = validateEvent(body, polarSignedHeaders(request), secret) as {
      id?: string;
      type: string;
      data?: unknown;
    };
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      captureRouteError("E2", { reason: "invalid_signature" }, error);
      return Response.json({ code: "E2" }, { status: 401 });
    }
    captureRouteError("E3", { reason: "webhook_verify_other" }, error);
    return Response.json({ code: "E3" }, { status: 401 });
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
