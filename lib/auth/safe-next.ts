const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EXACT = new Set([
  "/history",
  "/generate",
  "/admin",
  "/settings",
  "/pricing",
  "/login",
  "/update-password",
]);

function decodeOnce(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function safeNextPath(value: string | null | undefined, fallback = "/history"): string {
  if (!value) return fallback;
  let path = value.trim();
  path = decodeOnce(path);
  path = decodeOnce(path);
  if (!path.startsWith("/")) return fallback;
  if (path.startsWith("//") || path.startsWith("/\\") || path.startsWith("\\")) return fallback;
  if (path.includes("\\") || path.includes("://")) return fallback;
  const cut = path.split(/[?#]/)[0] ?? path;
  if (cut !== path && (path.includes("//") || /%2f/i.test(value))) return fallback;
  if (EXACT.has(cut)) return cut;
  const publicPage = cut.match(/^\/p\/([^/]+)$/);
  if (publicPage && UUID.test(publicPage[1]!)) return `/p/${publicPage[1]}`;
  return fallback;
}
