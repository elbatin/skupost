import { cookies } from "next/headers";
import { isFunnelEvent } from "@/lib/attribution/events";
import { ACQUISITION_COOKIE, parseTouch, sanitizeAttribution } from "@/lib/attribution/touch";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { recordFunnelEvent } from "@/lib/supabase/anon-demos";

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const payload = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (!isFunnelEvent(payload.event)) {
    return Response.json({ ok: false }, { status: 400 });
  }

  const jar = await cookies();
  const touch = parseTouch(jar.get(ACQUISITION_COOKIE)?.value);
  const fromUrl = sanitizeAttribution(typeof payload.utm_source === "string" ? payload.utm_source : "", 120);
  const utmSource = fromUrl || touch?.source || "";
  const utmCampaign = fromUrl
    ? sanitizeAttribution(typeof payload.utm_campaign === "string" ? payload.utm_campaign : "", 120)
    : (touch?.campaign ?? "");
  const errorCode =
    payload.event === "demo_fail" ? sanitizeAttribution(String(payload.error_code ?? ""), 80) : null;

  const ok = await recordFunnelEvent({
    event: payload.event,
    utmSource,
    utmCampaign,
    errorCode: errorCode || null,
  });
  if (!ok) return Response.json({ ok: false }, { status: 503 });
  return Response.json({ ok: true });
}
