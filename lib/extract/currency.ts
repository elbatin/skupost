export function formatShopPrice(amount: number): string | undefined {
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  const cents = Math.round(amount * 100);
  if (cents <= 0) return undefined;
  if (cents % 100 === 0) return String(cents / 100);
  return (cents / 100).toFixed(2);
}

export function pickUniqloAmount(
  promo: number | undefined,
  base: number | undefined,
): number | undefined {
  const amounts = [promo, base].filter(
    (value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0,
  );
  return amounts.find((value) => value >= 2) ?? amounts[0];
}

export function currencyFromHost(hostname: string): string | undefined {
  const host = hostname.toLowerCase();
  if (host.endsWith(".tr") || host.includes("trendyol") || host.includes("hepsiburada")) {
    return "TRY";
  }
  if (host.endsWith(".uk") || host.includes("co.uk") || /(^|\.)uk\./.test(host)) return "GBP";
  if (host.endsWith(".au") || host.includes("com.au") || /(^|\.)au\./.test(host)) return "AUD";
  if (host.endsWith(".ca") || /(^|\.)ca\./.test(host)) return "CAD";
  if (/\.(de|fr|it|es|nl)$/.test(host)) return "EUR";
  if (host.endsWith(".com") || host.endsWith(".myshopify.com") || host.includes("keepcup")) {
    return "USD";
  }
  return undefined;
}
