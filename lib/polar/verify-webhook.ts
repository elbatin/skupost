import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { Webhook } from "standardwebhooks";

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

export function verifyPolarWebhook(
  body: string,
  headers: Record<string, string>,
  secret: string,
): PolarEvent {
  try {
    const spec = new Webhook(secret).verify(body, headers);
    const event = asEvent(spec);
    if (event) return event;
  } catch {
    // Polar historically signed with the literal secret bytes; SDK matches that.
  }

  try {
    return validateEvent(body, headers, secret) as PolarEvent;
  } catch (error) {
    if (error instanceof WebhookVerificationError) throw error;
    const parsed = asEvent(JSON.parse(body) as unknown);
    if (parsed) return parsed;
    throw error;
  }
}
