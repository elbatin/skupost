import type { Polar } from "@polar-sh/sdk";
import type { Discount } from "@polar-sh/sdk/models/components/discount.js";
import { LAUNCH_DISCOUNT_CODE } from "@/lib/polar/launch-offer";

export { LAUNCH_DISCOUNT_CODE, LAUNCH_DISCOUNT_PERCENT } from "@/lib/polar/launch-offer";

const CACHE_MS = 10 * 60 * 1000;
let cachedId: { id: string | null; at: number } | null = null;

async function firstListItems<T>(listed: Promise<unknown>): Promise<T[]> {
  const page = await listed;
  if (!page || typeof page !== "object") return [];
  const record = page as { result?: { items?: T[] }; items?: T[] };
  if (Array.isArray(record.result?.items)) return record.result.items;
  if (Array.isArray(record.items)) return record.items;
  return [];
}

function isLaunchDiscount(item: Discount): boolean {
  const code = item.code?.trim().toUpperCase();
  if (code === LAUNCH_DISCOUNT_CODE) return true;
  const name = item.name?.replace(/\s+/g, " ").trim().toLowerCase() ?? "";
  return name === "launch 20%" || name.startsWith("launch 20");
}

export async function launchDiscountId(polar: Polar): Promise<string | null> {
  if (cachedId && Date.now() - cachedId.at < CACHE_MS) return cachedId.id;
  try {
    const seen = new Map<string, Discount>();
    for (const query of [LAUNCH_DISCOUNT_CODE, "Launch"]) {
      const items = await firstListItems<Discount>(
        polar.discounts.list({ query, limit: 20 }) as unknown as Promise<unknown>,
      );
      for (const item of items) {
        if (item.id) seen.set(item.id, item);
      }
    }
    const match = [...seen.values()].find(isLaunchDiscount);
    cachedId = { id: match?.id ?? null, at: Date.now() };
    return cachedId.id;
  } catch {
    cachedId = { id: null, at: Date.now() };
    return null;
  }
}

export function withLaunchDiscountCode(checkoutUrl: string): string {
  try {
    const url = new URL(checkoutUrl);
    if (!url.searchParams.get("discount_code")) {
      url.searchParams.set("discount_code", LAUNCH_DISCOUNT_CODE);
    }
    return url.toString();
  } catch {
    return checkoutUrl;
  }
}
