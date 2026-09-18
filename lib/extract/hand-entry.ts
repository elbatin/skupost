import type { ExtractErrorCode } from "./types";

export function isHandEntryHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    /(^|\.)(walmart|etsy|ebay|target|bestbuy|wayfair|newegg|adidas|sephora|nordstrom|macys|homedepot|patagonia|costco|zara|asos|rei|hm|shein|aliexpress|lululemon|gymshark)\.com$/.test(
      host,
    ) || /(^|\.)(trendyol|shein|aliexpress|hepsiburada)\./.test(host)
  );
}

export const OPEN_HAND_ENTRY_REASONS = [
  "blocked_by_site",
  "fetch_failed",
  "timeout",
  "no_title",
  "rate_limited",
  "too_large",
  "unsupported_type",
  "invalid_url",
  "blocked_address",
  "too_many_redirects",
] as const;

export type OpenHandEntryReason = (typeof OPEN_HAND_ENTRY_REASONS)[number];

export function isOpenHandEntryReason(
  reason: string | null | undefined,
): reason is OpenHandEntryReason {
  return Boolean(reason && (OPEN_HAND_ENTRY_REASONS as readonly string[]).includes(reason));
}

export function extractFailureCode(
  hostname: string,
  fallback: ExtractErrorCode = "no_title",
): ExtractErrorCode {
  return isHandEntryHost(hostname) ? "blocked_by_site" : fallback;
}
