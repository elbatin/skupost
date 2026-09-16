import { parseJsonLdFromHtml } from "./json-ld";
import { parseOpenGraphFromHtml } from "./open-graph";
import {
  parseAmazon,
  parseEbayFromHtml,
  parseEtsyFromHtml,
  parseItempropFromHtml,
  parseShopifyFromHtml,
  parseTargetFromHtml,
  parseWalmartFromHtml,
} from "./sites";
import type { ProductDraft } from "./types";

export function cleanProductTitle(raw: string): string {
  let title = raw.replace(/\s+/g, " ").trim();
  title = title.replace(/\s+[|\-–—:]\s+(amazon|etsy|ebay|walmart|target|shopify)[^]*$/i, "");
  title = title.replace(/\s+:\s+amazon\.com[^]*$/i, "");
  const colon = title.lastIndexOf(" : ");
  if (colon > 12 && /amazon/i.test(title.slice(colon))) {
    title = title.slice(0, colon).trim();
  }
  return title.trim() || raw.trim();
}

function fillEmpty(target: Partial<ProductDraft>, source: Partial<ProductDraft>): void {
  const keys = [
    "title",
    "description",
    "price",
    "currency",
    "image_url",
    "brand",
  ] as const;
  for (const key of keys) {
    if (!target[key] && source[key]) target[key] = source[key];
  }
}

export function currencyFromHost(hostname: string): string | undefined {
  const host = hostname.toLowerCase();
  if (host.endsWith(".tr") || host.includes("trendyol") || host.includes("hepsiburada")) {
    return "TRY";
  }
  if (host.endsWith(".uk") || host.includes("co.uk")) return "GBP";
  if (/\.(de|fr|it|es|nl)$/.test(host)) return "EUR";
  if (
    host.endsWith(".ca") ||
    host.endsWith(".com.au") ||
    /\.walmart\.com$/i.test(host) ||
    host.endsWith(".myshopify.com")
  ) {
    return "USD";
  }
  return undefined;
}

export function isJunkProductTitle(title: string): boolean {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length < 4) return true;
  if (/^amazon(\.[a-z.]+)?\s*[:|]/i.test(t)) return true;
  if (/^(etsy|ebay|walmart|target|trendyol|hepsiburada)\s*[:|]/i.test(t)) return true;
  return false;
}

function isMarketplaceBrand(brand: string): boolean {
  const compact = brand.toLowerCase().replace(/[^a-z]/g, "");
  return (
    compact === "amazon" ||
    compact.startsWith("amazoncom") ||
    compact === "etsy" ||
    compact === "ebay" ||
    compact === "walmart" ||
    compact === "target" ||
    compact === "shopify" ||
    compact === "trendyol" ||
    compact === "hepsiburada"
  );
}

function finish(merged: Partial<ProductDraft>, pageUrl: URL): Partial<ProductDraft> {
  if (merged.title) merged.title = cleanProductTitle(merged.title);
  if (merged.title && isJunkProductTitle(merged.title)) {
    merged.title = undefined;
  }
  if (merged.description) {
    merged.description = merged.description.replace(/\s+/g, " ").trim().slice(0, 4000);
  }
  if (merged.price && !merged.currency) {
    merged.currency = currencyFromHost(pageUrl.hostname);
  }
  if (merged.brand && isMarketplaceBrand(merged.brand)) {
    merged.brand = undefined;
  }
  return merged;
}

export function parseProductHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  const merged: Partial<ProductDraft> = {};
  fillEmpty(merged, parseAmazon(null, html, pageUrl));
  fillEmpty(merged, parseEtsyFromHtml(html, pageUrl));
  fillEmpty(merged, parseEbayFromHtml(html, pageUrl));
  fillEmpty(merged, parseWalmartFromHtml(html, pageUrl));
  fillEmpty(merged, parseTargetFromHtml(html, pageUrl));
  fillEmpty(merged, parseShopifyFromHtml(html));
  fillEmpty(merged, parseJsonLdFromHtml(html));
  fillEmpty(merged, parseItempropFromHtml(html));
  fillEmpty(merged, parseOpenGraphFromHtml(html, pageUrl));
  if (!merged.title) {
    const titleTag = html.match(/<title[^>]*>([^<]+)/i)?.[1]?.replace(/\s+/g, " ").trim();
    if (titleTag) merged.title = titleTag;
  }
  return finish(merged, pageUrl);
}
