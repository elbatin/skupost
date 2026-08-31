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

function decodeSignature(value: string): Buffer | null {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  const decoded = Buffer.from(padded + pad, "base64");
  return decoded.length > 0 ? decoded : null;
}

function hmacKeys(secret: string): Buffer[] {
  return [Buffer.from(secret, "utf8")];
}

function hmacMatches(key: Buffer, signed: string, offered: Buffer[]): boolean {
  const digest = createHmac("sha256", key).update(signed, "utf8").digest();
  return offered.some((signature) => {
    if (signature.length !== digest.length) return false;
    return timingSafeEqual(signature, digest);
  });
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
    .filter((part): part is string => Boolean(part))
    .map(decodeSignature)
    .filter((part): part is Buffer => part !== null);

  const matched = hmacKeys(secret).some((key) => hmacMatches(key, signed, offered));
  if (!matched) {
    throw new WebhookVerificationError("No matching signature found");
  }

  const event = asEvent(JSON.parse(body) as unknown);
  if (!event) {
    throw new WebhookVerificationError("Invalid payload");
  }
  return event;
}
