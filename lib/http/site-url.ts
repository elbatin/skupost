export function configuredSiteOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function publicSiteOrigin(request: Request): string {
  return configuredSiteOrigin() ?? new URL(request.url).origin;
}
