import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { polarEnv } from "@/lib/polar/env";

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
    else if (/^[A-Za-z0-9+/=]+$/.test(token) && token.length >= 20) out.push(token);
  }
  return [...new Set(out)];
}

function equalB64(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function hmacB64(key: Buffer, msg: Buffer): string {
  return createHmac("sha256", key).update(msg).digest("base64");
}

function keysForSecret(secret: string): Buffer[] {
  const stripped = secret.startsWith("whsec_")
    ? secret.slice("whsec_".length)
    : secret.startsWith("polar_whs_")
      ? secret.slice("polar_whs_".length)
      : secret;
  const keys: Buffer[] = [
    Buffer.from(secret, "utf8"),
    Buffer.from(secret.trim(), "utf8"),
    Buffer.from(stripped, "utf8"),
  ];
  try {
    keys.push(Buffer.from(stripped, "base64"));
  } catch {
    /* ignore */
  }
  try {
    keys.push(Buffer.from(stripped + "==", "base64"));
  } catch {
    /* ignore */
  }
  keys.push(Buffer.from(Buffer.from(secret, "utf8").toString("base64"), "base64"));
  return keys.filter((k) => k.length > 0);
}

function bodyVariants(body: Buffer): Buffer[] {
  const utf8 = body.toString("utf8");
  const strippedBom = utf8.charCodeAt(0) === 0xfeff ? utf8.slice(1) : utf8;
  const variants: string[] = [utf8, strippedBom];
  if (utf8.endsWith("\n")) variants.push(utf8.slice(0, -1));
  else variants.push(utf8 + "\n");
  if (utf8.endsWith("\r\n")) variants.push(utf8.slice(0, -2));
  try {
    const parsed = JSON.parse(utf8) as unknown;
    variants.push(JSON.stringify(parsed));
    variants.push(JSON.stringify(parsed).replace(/:/g, ": ").replace(/,/g, ", "));
  } catch {
    /* ignore */
  }
  return [...new Set(variants)].map((s) => Buffer.from(s, "utf8"));
}

function idVariants(msgId: string, body: Buffer): string[] {
  const ids = [msgId];
  try {
    const parsed = JSON.parse(body.toString("utf8")) as {
      id?: unknown;
      data?: { id?: unknown };
    };
    if (typeof parsed.id === "string") ids.push(parsed.id);
    if (typeof parsed.data?.id === "string") ids.push(parsed.data.id);
  } catch {
    /* ignore */
  }
  return [...new Set(ids.filter(Boolean))];
}

function polarSignatureMatches(secret: string, request: Request, body: Buffer): boolean {
  const msgId = request.headers.get("webhook-id")?.trim() ?? "";
  const ts = request.headers.get("webhook-timestamp")?.trim() ?? "";
  const sigs = signaturesFromHeader(request.headers.get("webhook-signature") ?? "");
  if (!msgId || !ts || sigs.length === 0) return false;

  const keys = keysForSecret(secret);
  const bodies = bodyVariants(body);
  const ids = idVariants(msgId, body);
  const tsNum = Number(ts);
  const timestamps = Number.isFinite(tsNum)
    ? [...new Set([ts, String(tsNum - 1), String(tsNum + 1)])]
    : [ts];

  for (const key of keys) {
    for (const id of ids) {
      for (const timestamp of timestamps) {
        for (const payload of bodies) {
          const dotted = Buffer.concat([Buffer.from(`${id}.${timestamp}.`, "utf8"), payload]);
          const dottedStr = Buffer.from(`${id}.${timestamp}.${payload.toString("utf8")}`, "utf8");
          for (const msg of [dotted, dottedStr, payload]) {
            const b64 = hmacB64(key, msg);
            if (sigs.some((sig) => equalB64(b64, sig))) return true;
          }
        }
      }
    }
  }
  return false;
}

export async function POST(request: Request) {
  const secret = polarEnv.webhookSecret;
  if (!secret) {
    return Response.json({ error: "missing_secret" }, { status: 401 });
  }

  const body = Buffer.from(await request.arrayBuffer());
  const headerNames: string[] = [];
  request.headers.forEach((_, name) => headerNames.push(name));
  const utf8 = body.toString("utf8");
  console.info("polar_webhook_capture", {
    headerNames: headerNames.sort(),
    webhookId: request.headers.get("webhook-id"),
    webhookTimestamp: request.headers.get("webhook-timestamp"),
    webhookSignature: request.headers.get("webhook-signature"),
    bodyLen: body.length,
    bodySha256: createHash("sha256").update(body).digest("hex"),
    bodyHead: utf8.slice(0, 80),
    bodyTail: utf8.slice(-40),
    bodyB64: body.toString("base64"),
    contentType: request.headers.get("content-type"),
    contentLength: request.headers.get("content-length"),
    userAgent: request.headers.get("user-agent"),
    secretLen: secret.length,
    secretPrefix: secret.slice(0, 6),
    secretSha256: createHash("sha256").update(secret, "utf8").digest("hex"),
  });

  if (!polarSignatureMatches(secret, request, body)) {
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }

  let event: { id?: string; type: string; data?: unknown };
  try {
    event = JSON.parse(utf8) as { id?: string; type: string; data?: unknown };
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
