import { parseHTML } from "linkedom";
import { parseAmazon, parseEtsy, parseMicrodata } from "@/lib/extract/sites";
import type { ProductDraft } from "@/lib/extract/types";

type JsonValue = null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

function asRecord(value: JsonValue | undefined): { [key: string]: JsonValue } | null {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  return null;
}

function firstString(value: JsonValue | undefined): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item);
      if (found) return found;
    }
  }
  const rec = asRecord(value);
  if (rec) {
    return firstString(rec.name ?? rec.url ?? rec["@id"]);
  }
  return null;
}

function isProductType(type: JsonValue | undefined): boolean {
  if (typeof type === "string") return type === "Product" || type.endsWith("/Product");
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
}

function fromProduct(node: { [key: string]: JsonValue }): Partial<ProductDraft> {
  const offersRaw = node.offers;
  const offers = Array.isArray(offersRaw) ? asRecord(offersRaw[0]) : asRecord(offersRaw);
  return {
    title: firstString(node.name) ?? undefined,
    description: firstString(node.description) ?? undefined,
    price: firstString(offers?.price ?? offers?.lowPrice) ?? undefined,
    currency: firstString(offers?.priceCurrency) ?? undefined,
    image_url: firstString(node.image) ?? undefined,
    brand: firstString(node.brand) ?? undefined,
  };
}

function parseJsonLd(document: Document): Partial<ProductDraft> {
  const merged: Partial<ProductDraft> = {};
  const scripts = document.querySelectorAll("script[type]");
  for (const script of scripts) {
    const type = script.getAttribute("type")?.toLowerCase() ?? "";
    if (!type.includes("ld+json")) continue;
    const text = script.textContent;
    if (!text) continue;
    let parsed: JsonValue;
    try {
      parsed = JSON.parse(text) as JsonValue;
    } catch {
      continue;
    }
    const nodes: { [key: string]: JsonValue }[] = [];
    collectNodes(parsed, nodes);
    for (const node of nodes) {
      if (!isProductType(node["@type"])) continue;
      const piece = fromProduct(node);
      fillEmpty(merged, piece);
    }
  }
  return merged;
}

function meta(document: Document, attr: "property" | "name", key: string): string | null {
  const nodes = document.querySelectorAll("meta");
  for (const node of nodes) {
    const name = (node.getAttribute(attr) ?? node.getAttribute("property") ?? node.getAttribute("name") ?? "")
      .trim()
      .toLowerCase();
    if (name !== key.toLowerCase()) continue;
    const content = node.getAttribute("content")?.trim();
    if (content) return content;
  }
  return null;
}

function parseOpenGraph(document: Document, pageUrl: URL): Partial<ProductDraft> {
  const image = meta(document, "property", "og:image");
  return {
    title: meta(document, "property", "og:title") ?? undefined,
    description: meta(document, "property", "og:description") ?? undefined,
    price: meta(document, "property", "product:price:amount") ?? undefined,
    currency: meta(document, "property", "product:price:currency") ?? undefined,
    image_url: image ? new URL(image, pageUrl).toString() : undefined,
  };
}

function parseHtmlFallback(document: Document): Partial<ProductDraft> {
  const title =
    document.querySelector("title")?.textContent?.trim() ||
    document.querySelector("h1")?.textContent?.trim();
  return {
    title: title || undefined,
    description: meta(document, "name", "description") ?? undefined,
  };
}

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

export function parseProductHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  const amazon = parseAmazon(null, html, pageUrl);
  if (amazon.title || /(^|\.)amazon\./i.test(pageUrl.hostname)) {
    if (amazon.title) amazon.title = cleanProductTitle(amazon.title);
    if (amazon.description) {
      amazon.description = amazon.description.replace(/\s+/g, " ").trim().slice(0, 4000);
    }
    return amazon;
  }

  const { document } = parseHTML(html);
  const merged: Partial<ProductDraft> = {};
  fillEmpty(merged, parseEtsy(document, pageUrl));
  fillEmpty(merged, parseJsonLd(document));
  fillEmpty(merged, parseMicrodata(document));
  fillEmpty(merged, parseOpenGraph(document, pageUrl));
  fillEmpty(merged, parseHtmlFallback(document));
  if (merged.title) merged.title = cleanProductTitle(merged.title);
  if (merged.description) {
    merged.description = merged.description.replace(/\s+/g, " ").trim().slice(0, 4000);
  }
  return merged;
}
