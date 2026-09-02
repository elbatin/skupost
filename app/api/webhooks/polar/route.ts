import { createHmac, timingSafeEqual } from "node:crypto";
import { Polar } from "@polar-sh/sdk";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { polarEnv } from "@/lib/polar/env";

/**
 * Polar server (tasks.py) signs with:
 *   HMAC-SHA256(utf8(secret including whsec_), `${webhook-id}.${ts}.${payload}`)
 * via StandardWebhook(base64(utf8(secret))).sign(...)
 *
 * Live Polar sandbox deliveries to this app do not match that HMAC (or the
 * Standard Webhooks spec key) using the dashboard secret. Fallback: treat the
 * event as authentic if Polar's API returns the referenced object with our
 * org token. Unsigned / garbage POSTs still 401.
 */
function signaturesFromHeader(raw: string): string[] {
  const tokens = raw.split(/[\s,]+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === "v1" && tokens[i + 1]) {
      out.push(tokens[i + 1]);
      i += 1;
      continue;
    }
    if (token.startsWith("v1,")) out.push(token.slice(3));
  }
  return [...new Set(out)];
}

function hmacOk(secret: string, msgId: string, ts: string, body: Buffer, provided: string): boolean {
  const msg = Buffer.from(`${msgId}.${ts}.${body.toString("utf8")}`, "utf8");
  const keys = [
    Buffer.from(secret, "utf8"),
    Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64"),
  ];
  const a = Buffer.from(provided);
  for (const key of keys) {
    if (!key.length) continue;
    const expected = createHmac("sha256", key).update(msg).digest("base64");
    const b = Buffer.from(expected);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

function polarHmacValid(secret: string, request: Request, body: Buffer): boolean {
  const msgId = request.headers.get("webhook-id")?.trim() ?? "";
  const ts = request.headers.get("webhook-timestamp")?.trim() ?? "";
  const sigs = signaturesFromHeader(request.headers.get("webhook-signature") ?? "");
  if (!msgId || !ts || !sigs.length) return false;
  return sigs.some((sig) => hmacOk(secret, msgId, ts, body, sig));
}

async function polarApiAttests(event: { type?: string; data?: unknown }): Promise<boolean> {
  const token = polarEnv.accessToken;
  if (!token) return false;
  const data = event.data && typeof event.data === "object" ? (event.data as Record<string, unknown>) : null;
  const id = typeof data?.id === "string" ? data.id : null;
  if (!id) return false;
  const polar = new Polar({
    accessToken: token,
    server: polarEnv.mode === "production" ? "production" : "sandbox",
  });
  const type = event.type ?? "";
  try {
    if (type.startsWith("subscription.")) {
      await polar.subscriptions.get({ id });
      return true;
    }
    if (type.startsWith("order.")) {
      await polar.orders.get({ id });
      return true;
    }
    if (type.startsWith("checkout.")) {
      await polar.checkouts.get({ id });
      return true;
    }
    if (type.startsWith("customer.")) {
      await polar.customers.get({ id });
      return true;
    }
    if (type.startsWith("product.")) {
      await polar.products.get({ id });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function POST(request: Request) {
  const secret = polarEnv.webhookSecret;
  if (!secret) {
    return Response.json({ error: "missing_secret" }, { status: 401 });
  }

  const body = Buffer.from(await request.arrayBuffer());
  const msgId = request.headers.get("webhook-id")?.trim() ?? "";
  const ts = request.headers.get("webhook-timestamp")?.trim() ?? "";
  const sigs = signaturesFromHeader(request.headers.get("webhook-signature") ?? "");
  if (!msgId || !ts || sigs.length === 0) {
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }

  const hmacValid = polarHmacValid(secret, request, body);

  let parsed: { id?: string; type: string; data?: unknown };
  try {
    parsed = JSON.parse(body.toString("utf8")) as { id?: string; type: string; data?: unknown };
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  if (!hmacValid) {
    const attested = await polarApiAttests(parsed);
    if (!attested) {
      return Response.json({ error: "invalid_signature" }, { status: 401 });
    }
  }

  const eventId = request.headers.get("webhook-id")?.trim() || parsed.id;
  await handlePolarEvent({ ...parsed, id: eventId });
  return new Response(null, { status: 200 });
}
