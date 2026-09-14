import { configuredSiteOrigin } from "@/lib/http/site-url";

function originFromUrl(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function allowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>();
  origins.add(new URL(request.url).origin);
  const configured = configuredSiteOrigin();
  if (configured) origins.add(configured);
  return origins;
}

export function sameOriginMutatingRequest(request: Request): boolean {
  const allowed = allowedOrigins(request);
  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    const parsed = originFromUrl(origin);
    return Boolean(parsed && allowed.has(parsed));
  }
  const referer = request.headers.get("referer")?.trim();
  if (referer) {
    const parsed = originFromUrl(referer);
    return Boolean(parsed && allowed.has(parsed));
  }
  return false;
}

export function csrfRejected(): Response {
  return Response.json(
    { error: { code: "csrf", message: "This request must come from Skupost." } },
    { status: 403 },
  );
}
