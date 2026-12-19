import type { ProductDraft } from "./types";

type JsonValue = null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

function asRecord(value: JsonValue | undefined): { [key: string]: JsonValue } | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  return null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function firstString(value: JsonValue | undefined): string | null {
  if (typeof value === "string" && value.trim()) return decodeEntities(value.trim());
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item);
      if (found) return found;
    }
  }
  const rec = asRecord(value);
  if (rec) return firstString(rec.name ?? rec.url ?? rec["@id"]);
  return null;
}

function isProductType(type: JsonValue | undefined): boolean {
  if (typeof type === "string") return /product/i.test(type);
  if (Array.isArray(type)) return type.some((item) => isProductType(item));
  return false;
}

function collectNodes(value: JsonValue, into: { [key: string]: JsonValue }[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, into);
    return;
  }
  const rec = asRecord(value);
  if (!rec) return;
  into.push(rec);
  if (rec["@graph"]) collectNodes(rec["@graph"], into);
  if (rec.hasVariant) collectNodes(rec.hasVariant, into);
  if (rec.offers) collectNodes(rec.offers, into);
}

function offerPrice(node: { [key: string]: JsonValue }): {
  price?: string;
  currency?: string;
} {
  const spec = asRecord(node.priceSpecification);
  return {
    price: firstString(node.price ?? node.lowPrice ?? spec?.price) ?? undefined,
    currency: firstString(node.priceCurrency ?? spec?.priceCurrency) ?? undefined,
  };
}

function offerList(raw: JsonValue | undefined): { [key: string]: JsonValue }[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => asRecord(item)).filter((item): item is { [key: string]: JsonValue } => Boolean(item));
  }
  const rec = asRecord(raw);
  return rec ? [rec] : [];
}

function firstPricedOffer(node: { [key: string]: JsonValue }): { [key: string]: JsonValue } | null {
  const list = offerList(node.offers);
  let fallback: { [key: string]: JsonValue } | null = null;
  for (const rec of list) {
    if (!fallback) fallback = rec;
    if (offerPrice(rec).price) return rec;
    const nested = rec.offers ? firstPricedOffer(rec) : null;
    if (nested && offerPrice(nested).price) return nested;
  }
  return fallback;
}

function fromProduct(node: { [key: string]: JsonValue }): Partial<ProductDraft> {
  const offers = firstPricedOffer(node);
  const variant = Array.isArray(node.hasVariant) ? asRecord(node.hasVariant[0]) : asRecord(node.hasVariant);
  const nested = variant ? firstPricedOffer(variant) : null;
  const priced = offers && offerPrice(offers).price ? offerPrice(offers) : nested ? offerPrice(nested) : {};
  return {
    title: firstString(node.name) ?? undefined,
    description: firstString(node.description) ?? undefined,
    price: priced.price,
    currency: priced.currency,
    image_url: firstString(node.image ?? variant?.image) ?? undefined,
    brand: firstString(node.brand) ?? undefined,
  };
}

function sanitizeJsonLd(raw: string): string {
  return raw
    .replace(/^\s*<!--[\s\S]*?-->\s*/, "")
    .replace(/,\s*([}\]])/g, "$1");
}

export function parseJsonLdFromHtml(html: string): Partial<ProductDraft> {
  const merged: Partial<ProductDraft> = {};
  const blocks = html.matchAll(
    /<script[^>]*type=["'][^"']*ld\+json[^"']*["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const block of blocks) {
    const text = block[1]?.trim();
    if (!text) continue;
    let parsed: JsonValue;
    try {
      parsed = JSON.parse(sanitizeJsonLd(text)) as JsonValue;
    } catch {
      continue;
    }
    const nodes: { [key: string]: JsonValue }[] = [];
    collectNodes(parsed, nodes);
    for (const node of nodes) {
      if (!isProductType(node["@type"])) continue;
      const piece = fromProduct(node);
      for (const key of ["title", "description", "price", "currency", "image_url", "brand"] as const) {
        if (!merged[key] && piece[key]) merged[key] = piece[key];
      }
    }
  }
  return merged;
}
