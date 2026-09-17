import { configuredSiteOrigin } from "@/lib/http/site-url";

function originFromUrl(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function foldLoopback(origin: string): string {
  try {
    const url = new URL(origin);
    if (url.hostname === "127.0.0.1" || url.hostname === "[::1]" || url.hostname === "::1") {
      url.hostname = "localhost";
    }
    return url.origin;
  } catch {
    return origin;
  }
}

function allowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>();
  origins.add(new URL(request.url).origin);
  const host = request.headers.get("host")?.trim();
  if (host && !/[\s/]/.test(host)) {
    try {
      origins.add(new URL(`${new URL(request.url).protocol}//${host}`).origin);
    } catch {
      /* ignore malformed host */
    }
  }
  const configured = configuredSiteOrigin();
  if (configured) origins.add(configured);
  return new Set([...origins, ...[...origins].map(foldLoopback)]);
}

function originAllowed(allowed: Set<string>, candidate: string): boolean {
  const folded = foldLoopback(candidate);
  return allowed.has(candidate) || allowed.has(folded);
}

export function sameOriginMutatingRequest(request: Request): boolean {
  const allowed = allowedOrigins(request);
  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    const parsed = originFromUrl(origin);
    return Boolean(parsed && originAllowed(allowed, parsed));
  }
  const referer = request.headers.get("referer")?.trim();
  if (referer) {
    const parsed = originFromUrl(referer);
    return Boolean(parsed && originAllowed(allowed, parsed));
  }
  return false;
}

export function csrfRejected(): Response {
  return Response.json(
    { error: { code: "csrf", message: "This request must come from Skupost." } },
    { status: 403 },
  );
}
