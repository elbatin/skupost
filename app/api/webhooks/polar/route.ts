import { createHmac, timingSafeEqual } from "node:crypto";
import { Polar } from "@polar-sh/sdk";
import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { polarEnv } from "@/lib/polar/env";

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
  if (!secret) return Response.json({ code: "E1" }, { status: 401 });

  const body = Buffer.from(await request.arrayBuffer());
  const headers = polarSignedHeaders(request);

  let event: { id?: string; type: string; data?: unknown };
  try {
    event = validateEvent(body, headers, secret) as {
      id?: string;
      type: string;
      data?: unknown;
    };
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) {
      return Response.json({ code: "E3" }, { status: 401 });
    }
    let parsed: { id?: string; type: string; data?: unknown };
    try {
      parsed = JSON.parse(body.toString("utf8")) as { id?: string; type: string; data?: unknown };
    } catch {
      return Response.json({ code: "E3" }, { status: 401 });
    }
    const msgId = headers["webhook-id"] ?? "";
    const ts = headers["webhook-timestamp"] ?? "";
    const sigs = signaturesFromHeader(headers["webhook-signature"] ?? "");
    const hmacValid =
      Boolean(msgId && ts && sigs.length) &&
      sigs.some((sig) => hmacOk(secret, msgId, ts, body, sig));
    if (!hmacValid && !(await polarApiAttests(parsed))) {
      return Response.json({ code: "E2" }, { status: 401 });
    }
    event = { ...parsed, id: msgId || parsed.id };
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
