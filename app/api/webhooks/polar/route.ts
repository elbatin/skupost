import { createHash, createHmac } from "node:crypto";
import { validateEvent, WebhookVerificationError } from "@polar-sh/sdk/webhooks";
import { handlePolarEvent } from "@/lib/polar/webhook-handler";
import { Webhook } from "standardwebhooks";

export async function POST(request: Request) {
  const secret =
    process.env.POLAR_ENV === "production"
      ? process.env.POLAR_WEBHOOK_SECRET
      : process.env.POLAR_SANDBOX_WEBHOOK_SECRET;
  if (!secret) return Response.json({ code: "E1" }, { status: 401 });

  const body = await request.text();
  const headers = Object.fromEntries(request.headers);

  const webhookId = request.headers.get("webhook-id") ?? "";
  const webhookTimestamp = request.headers.get("webhook-timestamp") ?? "";
  const webhookSignature = request.headers.get("webhook-signature") ?? "";
  const signedContent = `${webhookId}.${webhookTimestamp}.${body}`;
  const computedSigA = createHmac("sha256", secret).update(signedContent).digest("base64");
  const computedSigB = createHmac("sha256", Buffer.from(secret.replace("whsec_", ""), "base64"))
    .update(signedContent)
    .digest("base64");
  console.info("polar_webhook_sig_probe", {
    receivedSignatureHeader: webhookSignature,
    computedSigA,
    computedSigB,
    webhookId,
    webhookTimestamp,
  });

  console.info("polar_webhook_secret_probe", {
    secretLength: secret.length,
    secretSha256: createHash("sha256").update(secret).digest("hex"),
    startsWithWhsec: secret.startsWith("whsec_"),
  });

  try {
    const eventFromStandard = new Webhook(secret).verify(body, {
      "webhook-id": webhookId,
      "webhook-timestamp": webhookTimestamp,
      "webhook-signature": webhookSignature,
    });
    console.info("polar_standardwebhooks_probe", {
      ok: true,
      type: (eventFromStandard as { type?: string } | undefined)?.type ?? null,
    });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.info("polar_standardwebhooks_probe", {
      ok: false,
      name: err.name,
      message: err.message,
      stack: err.stack,
    });
  }

  let event: { id?: string; type: string; data?: unknown };
  try {
    event = validateEvent(body, headers, secret) as {
      id?: string;
      type: string;
      data?: unknown;
    };
    console.info("polar_validateEvent_probe", { ok: true, type: event.type });
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.info("polar_validateEvent_probe", {
      ok: false,
      name: err.name,
      message: err.message,
      stack: err.stack,
    });
    if (error instanceof WebhookVerificationError) {
      return Response.json({ code: "E2" }, { status: 401 });
    }
    return Response.json({ code: "E3" }, { status: 401 });
  }

  await handlePolarEvent(event);
  return new Response(null, { status: 200 });
}
