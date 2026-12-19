import type { ProductDraft } from "./types";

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

function meta(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const a = html.match(
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)["']`, "i"),
  );
  const b = html.match(
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["']`, "i"),
  );
  const value = decodeEntities((a?.[1] ?? b?.[1] ?? "").trim());
  return value || undefined;
}

function parseTwitterMoney(html: string): { price?: string; currency?: string } {
  const label = meta(html, "twitter:label1") ?? "";
  const data = meta(html, "twitter:data1") ?? "";
  if (!/price/i.test(label) || !data) return {};
  const currency = /₺|tl\b|try\b/i.test(data)
    ? "TRY"
    : /\$|usd\b/i.test(data)
      ? "USD"
      : /€|eur\b/i.test(data)
        ? "EUR"
        : /£|gbp\b/i.test(data)
          ? "GBP"
          : undefined;
  const digits = data.replace(/[^\d,.]/g, "");
  if (!digits) return { currency };
  const normalized =
    digits.includes(",") && !digits.includes(".")
      ? digits.replace(",", ".")
      : digits.includes(",") && digits.includes(".")
        ? digits.replace(/\./g, "").replace(",", ".")
        : digits;
  const amount = Number.parseFloat(normalized);
  if (!Number.isFinite(amount)) return { currency };
  return { price: String(amount), currency };
}

export function parseOpenGraphFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  const image =
    meta(html, "og:image:secure_url") ?? meta(html, "og:image") ?? meta(html, "twitter:image");
  let image_url: string | undefined;
  if (image) {
    try {
      image_url = new URL(image, pageUrl).toString();
    } catch {
      image_url = image;
    }
  }
  if (image_url?.startsWith("http://")) {
    image_url = `https://${image_url.slice("http://".length)}`;
  }
  const twitter = parseTwitterMoney(html);
  const twitterBrandLabel = meta(html, "twitter:label2") ?? "";
  const twitterBrand = /brand/i.test(twitterBrandLabel) ? meta(html, "twitter:data2") : undefined;
  return {
    title: meta(html, "og:title"),
    description: meta(html, "og:description"),
    price: meta(html, "product:price:amount") ?? meta(html, "og:price:amount") ?? twitter.price,
    currency:
      meta(html, "product:price:currency") ?? meta(html, "og:price:currency") ?? twitter.currency,
    image_url,
    brand: meta(html, "product:brand") ?? twitterBrand,
  };
}
