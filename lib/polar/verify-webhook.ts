import { createHmac, timingSafeEqual } from "node:crypto";
import { WebhookVerificationError } from "@polar-sh/sdk/webhooks";

type PolarEvent = { id?: string; type: string; data?: unknown };

function asEvent(value: unknown): PolarEvent | null {
  if (!value || typeof value !== "object") return null;
  const type = (value as { type?: unknown }).type;
  if (typeof type !== "string" || !type) return null;
  const id = (value as { id?: unknown }).id;
  return {
    id: typeof id === "string" ? id : undefined,
    type,
    data: (value as { data?: unknown }).data,
  };
}

function hmacKeys(secret: string): Buffer[] {
  const keys = [Buffer.from(secret, "utf8")];
  const remainder = secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret;
  try {
    const decoded = Buffer.from(remainder, "base64");
    if (decoded.length > 0) keys.push(decoded);
  } catch {
    // ignore malformed base64
  }
  return keys;
}

function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function verifyPolarWebhook(
  body: string,
  headers: Record<string, string>,
  secret: string,
): PolarEvent {
  const msgId = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signatureHeader = headers["webhook-signature"];
  if (!msgId || !timestamp || !signatureHeader) {
    throw new WebhookVerificationError("Missing required headers");
  }

  const signed = `${msgId}.${timestamp}.${body}`;
  const offered = signatureHeader
    .split(" ")
    .map((part) => part.split(",")[1])
    .filter((part): part is string => Boolean(part));

  const matched = hmacKeys(secret).some((key) => {
    const expected = createHmac("sha256", key).update(signed).digest("base64");
    return offered.some((signature) => same(expected, signature));
  });

  if (!matched) {
    throw new WebhookVerificationError("No matching signature found");
  }

  const event = asEvent(JSON.parse(body) as unknown);
  if (!event) {
    throw new WebhookVerificationError("Invalid payload");
  }
  return event;
}
