import type { ProductDraft } from "./types";

function meta(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const a = html.match(
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)["']`, "i"),
  );
  const b = html.match(
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["']`, "i"),
  );
  const value = (a?.[1] ?? b?.[1] ?? "").trim();
  return value || undefined;
}

export function parseOpenGraphFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  const image = meta(html, "og:image");
  let image_url: string | undefined;
  if (image) {
    try {
      image_url = new URL(image, pageUrl).toString();
    } catch {
      image_url = image;
    }
  }
  return {
    title: meta(html, "og:title"),
    description: meta(html, "og:description"),
    price: meta(html, "product:price:amount") ?? meta(html, "og:price:amount"),
    currency: meta(html, "product:price:currency") ?? meta(html, "og:price:currency"),
    image_url,
    brand: meta(html, "product:brand") ?? meta(html, "og:site_name"),
  };
}
