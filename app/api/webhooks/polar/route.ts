import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { polarEnv } from "@/lib/polar/env";

/**
 * Polar signs Standard Webhooks over the HTTP body with:
 *   HMAC-SHA256(key = UTF-8 bytes of the full secret including `whsec_`,
 *               msg = `${webhook-id}.${unix_ts}.${raw_body}`)
 * then sends `webhook-signature: v1,<base64>`.
 *
 * `@polar-sh/sdk` validateEvent base64-encodes the secret so `standardwebhooks`
 * recovers those literal key bytes. Do not pass `Object.fromEntries(headers)`:
 * Fetch/undici may join a comma-containing signature with `", "`, which breaks
 * `v1,<sig>` parsing. Reconstruct only the three webhook-* headers Polar signed.
 */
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
  const secret = polarEnv.webhookSecret;
  if (!secret) {
    return Response.json({ error: "missing_secret" }, { status: 401 });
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
      return Response.json({ error: "invalid_signature" }, { status: 401 });
    }
    throw error;
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
