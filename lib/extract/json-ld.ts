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

function firstOffer(node: { [key: string]: JsonValue }): { [key: string]: JsonValue } | null {
  const offersRaw = node.offers;
  if (Array.isArray(offersRaw)) {
    for (const item of offersRaw) {
      const rec = asRecord(item);
      if (rec) return rec;
    }
    return null;
  }
  return asRecord(offersRaw);
}

function fromProduct(node: { [key: string]: JsonValue }): Partial<ProductDraft> {
  const offers = firstOffer(node);
  const variant = Array.isArray(node.hasVariant) ? asRecord(node.hasVariant[0]) : asRecord(node.hasVariant);
  const nested = variant ? firstOffer(variant) : null;
  return {
    title: firstString(node.name) ?? undefined,
    description: firstString(node.description) ?? undefined,
    price: firstString(offers?.price ?? offers?.lowPrice ?? nested?.price ?? nested?.lowPrice) ?? undefined,
    currency:
      firstString(offers?.priceCurrency ?? nested?.priceCurrency) ?? undefined,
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
