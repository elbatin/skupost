export function amazonProductUrl(raw: string): { href: string; searchOnly: boolean } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)amazon\./i.test(url.hostname)) return null;
  const dp = url.pathname.match(
    /(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/product\/|\/asin\/)([A-Z0-9]{10})/i,
  );
  const asinQuery = url.searchParams.get("asin") ?? url.searchParams.get("ASIN");
  const asin = dp?.[1] ?? (asinQuery && /^[A-Z0-9]{10}$/i.test(asinQuery) ? asinQuery : null);
  if (asin) {
    return { href: `${url.origin}/dp/${asin.toUpperCase()}`, searchOnly: false };
  }
  const search = /\/s$/i.test(url.pathname) || url.pathname === "/s";
  return { href: url.href, searchOnly: search };
}
