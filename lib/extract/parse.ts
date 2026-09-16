import { parseJsonLdFromHtml } from "./json-ld";
import { parseOpenGraphFromHtml } from "./open-graph";
import {
  parseAmazon,
  parseBagguFromHtml,
  parseCeraveFromHtml,
  parseEbayFromHtml,
  parseEtsyFromHtml,
  parseHepsiburadaFromHtml,
  parseItempropFromHtml,
  parseNeweggFromHtml,
  parseShopifyFromHtml,
  parseTargetFromHtml,
  parseTrendyolFromHtml,
  parseUniqloFromHtml,
  parseWalmartFromHtml,
  parseWayfairFromHtml,
} from "./sites";
import type { ProductDraft } from "./types";

function decodeTitleEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "’")
    .replace(/&reg;/gi, "®")
    .replace(/&#174;/g, "®")
    .replace(/&trade;/gi, "™")
    .replace(/&#8482;/g, "™")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n: string) => {
      const code = Number.parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : _;
    });
}

export function cleanProductTitle(raw: string): string {
  let title = decodeTitleEntities(raw).replace(/\s+/g, " ").trim();
  title = title.replace(
    /\s+[|\-–—:]\s+(amazon|etsy|ebay|walmart|target|shopify|wayfair|ikea|hepsiburada|trendyol|uniqlo|newegg|cerave|lubriderm|aquaphor|steelcase|phones|dell usa|365-night)[^]*$/i,
    "",
  );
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
    if (target[key] || !source[key]) continue;
    if (key === "title" && isJunkProductTitle(cleanProductTitle(source.title ?? ""))) continue;
    target[key] = source[key];
  }
}

export function currencyFromHost(hostname: string): string | undefined {
  const host = hostname.toLowerCase();
  if (host.endsWith(".tr") || host.includes("trendyol") || host.includes("hepsiburada")) {
    return "TRY";
  }
  if (host.endsWith(".uk") || host.includes("co.uk")) return "GBP";
  if (host.endsWith(".au") || host.includes("com.au")) return "AUD";
  if (/\.(de|fr|it|es|nl)$/.test(host)) return "EUR";
  if (host.endsWith(".ca") || /\.walmart\.com$/i.test(host) || host.endsWith(".myshopify.com")) {
    return "USD";
  }
  return undefined;
}

export function isJunkProductTitle(title: string): boolean {
  const t = decodeTitleEntities(title).replace(/\s+/g, " ").trim();
  if (t.length < 4) return true;
  if (/^amazon(\.[a-z.]+)?\s*[:|]?$/i.test(t)) return true;
  if (/^amazon(\.[a-z.]+)?\s*[:|]/i.test(t)) return true;
  if (/^(etsy|ebay|walmart|target|trendyol|hepsiburada)\s*[:|]/i.test(t)) return true;
  if (/^attention required/i.test(t)) return true;
  if (/cloudflare/i.test(t) && t.length < 80) return true;
  if (/tüm değerlendirmeler|all reviews|customer reviews/i.test(t) && t.length < 40) return true;
  if (/change your region|select your country|choose a country|select your region/i.test(t)) {
    return true;
  }
  if (/^department navigation$/i.test(t)) return true;
  if (/hang tight|routing to checkout|just a moment/i.test(t)) return true;
  if (/^gap$/i.test(t)) return true;
  if (!t) return true;
  if (/women.?s sweaters, cardigans and rollneck/i.test(t)) return true;
  if (/\b(watches|eyewear|accessories)\b/i.test(t) && /5-star reviews/i.test(t)) return true;
  if (/high waist, capris & yoga/i.test(t)) return true;
  if (/^men'?s sale$/i.test(t)) return true;
  if (/designer \[facets\]/i.test(t)) return true;
  if (/l\.l\.bean international/i.test(t)) return true;
  if (/^all underwear$/i.test(t)) return true;
  if (/bras, undies, leggings and more/i.test(t)) return true;
  if (/stylish water bottles, travel mugs/i.test(t)) return true;
  if (/innisfree 공식 온라인 쇼핑몰/i.test(t)) return true;
  if (/women leather handbags|ladies handbags/i.test(t)) return true;
  if (/kitchen appliances, vacuums/i.test(t)) return true;
  if (/mini to the max - dji global/i.test(t)) return true;
  if (/create today, enrich tomorrow/i.test(t)) return true;
  if (/play has no limits/i.test(t)) return true;
  if (/introducing steam deck/i.test(t)) return true;
  if (/\bon steam$/i.test(t) && t.length < 40) return true;
  if (/^mango shop$/i.test(t)) return true;
  if (/can't find a product|discover your next holy grai/i.test(t)) return true;
  if (/the destination to explore your beauty/i.test(t)) return true;
  if (/contemporary, mid century & modern sectional/i.test(t)) return true;
  if (/^home$/i.test(t)) return true;
  if (/fairphone shop/i.test(t)) return true;
  if (/deloitte ai pc|saniyelik video/i.test(t)) return true;
  return false;
}

function isMarketplaceBlurb(text: string): boolean {
  return /en iyi fiyatla|şimdi indirimli fiyatla sipariş|ayağınıza gelsin|buy it now on|shop now at|free shipping on most stuff|even the big stuff|shop .+ at uniqlo|read customer reviews, explore styling ideas|once you know, you newegg/i.test(
    text,
  );
}

function brandFromHostname(hostname: string): string | undefined {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host.includes("thenorthface")) return "The North Face";
  if (host.includes("uniqlo")) return "Uniqlo";
  if (host.includes("apple.com")) return "Apple";
  if (host.includes("nike.com")) return "Nike";
  if (host.includes("ikea.")) return "IKEA";
  if (host.includes("gymshark")) return "Gymshark";
  if (host.includes("allbirds")) return "Allbirds";
  if (host.includes("rothys")) return "Rothy's";
  if (host.includes("miir.com")) return "MiiR";
  if (host.includes("stanley1913")) return "Stanley";
  if (host.includes("keepcup")) return "KeepCup";
  if (host.includes("saiehello")) return "Saie";
  if (host.includes("meritbeauty")) return "Merit";
  if (host.includes("kosas.com")) return "Kosas";
  if (host.includes("glossier")) return "Glossier";
  if (host.includes("aveeno.com")) return "Aveeno";
  if (host.includes("olay.com")) return "Olay";
  if (host.includes("cerave.com")) return "CeraVe";
  if (host.includes("theordinary")) return "The Ordinary";
  if (host.includes("lubriderm")) return "Lubriderm";
  if (host.includes("aquaphor")) return "Aquaphor";
  if (host.includes("fujifilm")) return "Fujifilm";
  if (host.includes("sony.com")) return "Sony";
  if (host.includes("dji.com")) return "DJI";
  if (host.includes("hermanmiller")) return "Herman Miller";
  if (host.includes("steelcase")) return "Steelcase";
  if (host.includes("autonomous")) return "Autonomous";
  if (host.includes("oneplus")) return "OnePlus";
  if (host.includes("nothing.tech")) return "Nothing";
  if (host.includes("samsung.com")) return "Samsung";
  if (host.includes("lenovo.com")) return "Lenovo";
  if (host.includes("dell.com")) return "Dell";
  if (host.includes("asus.com")) return "ASUS";
  if (host.includes("razer.com")) return "Razer";
  if (host.includes("tuftandneedle")) return "Tuft & Needle";
  if (host.includes("nectarsleep")) return "Nectar";
  if (host.includes("brooklinen")) return "Brooklinen";
  if (host.includes("fitbit.com")) return "Fitbit";
  if (host.includes("amazfit.com")) return "Amazfit";
  if (host.includes("garmin.com")) return "Garmin";
  return undefined;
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

export function finish(merged: Partial<ProductDraft>, pageUrl: URL): Partial<ProductDraft> {
  if (merged.title) merged.title = cleanProductTitle(merged.title);
  if (merged.title && isJunkProductTitle(merged.title)) {
    merged.title = undefined;
  }
  if (merged.description) {
    merged.description = merged.description
      .replace(/([A-Z]{4,})([A-Z][a-z])/g, "$1 $2")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 4000);
    if (isMarketplaceBlurb(merged.description)) merged.description = undefined;
  }
  if (merged.price) {
    const compact = merged.price.replace(/[^\d,.]/g, "");
    if (compact) {
      const normalized =
        compact.includes(",") && !compact.includes(".")
          ? compact.replace(",", ".")
          : compact.includes(",") && compact.includes(".")
            ? compact.replace(/\./g, "").replace(",", ".")
            : compact;
      const amount = Number.parseFloat(normalized);
      if (Number.isFinite(amount) && amount > 0) merged.price = String(amount);
      else merged.price = undefined;
    }
  }
  if (merged.price && !merged.currency) {
    merged.currency = currencyFromHost(pageUrl.hostname);
  }
  if (merged.image_url) {
    if (merged.image_url.startsWith("http://")) {
      merged.image_url = `https://${merged.image_url.slice("http://".length)}`;
    } else if (merged.image_url.startsWith("//")) {
      merged.image_url = `https:${merged.image_url}`;
    } else if (merged.image_url.startsWith("/")) {
      try {
        merged.image_url = new URL(merged.image_url, pageUrl.origin).toString();
      } catch {
        /* keep as-is */
      }
    }
  }
  if (
    merged.image_url &&
    (/\.gif(?:$|[?#])/i.test(merged.image_url) ||
      /sprite|1x1|grey-pixel|blank\./i.test(merged.image_url) ||
      /\/(?:transparent|placeholder|pixel)\.(?:gif|png|jpg|jpeg|webp)(?:$|[?#])/i.test(
        merged.image_url,
      ))
  ) {
    merged.image_url = undefined;
  }
  if (merged.brand) {
    const cut = merged.brand.split("|")[0]?.trim();
    if (cut) merged.brand = cut;
    if (/^https?:\/\//i.test(merged.brand)) {
      merged.brand = brandFromHostname(pageUrl.hostname) ?? undefined;
    } else if (/\.(com|net|org|co)$/i.test(merged.brand)) {
      merged.brand = merged.brand.replace(/\.(com|net|org|co)$/i, "");
    } else if (/-production$/i.test(merged.brand)) {
      merged.brand =
        brandFromHostname(pageUrl.hostname) ?? merged.brand.replace(/-production$/i, "");
    }
  }
  if (merged.brand && isMarketplaceBrand(merged.brand)) {
    merged.brand = undefined;
  }
  const hostBrand = brandFromHostname(pageUrl.hostname);
  if (merged.brand && merged.title) {
    const brandNorm = merged.brand.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const titleNorm = merged.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (brandNorm && (titleNorm.includes(brandNorm) || brandNorm.includes(titleNorm))) {
      merged.brand = hostBrand ?? merged.brand;
    }
  }
  if (hostBrand && merged.brand) {
    const brandNorm = merged.brand.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const hostNorm = hostBrand.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (brandNorm.startsWith(hostNorm) && /beauty|cosmetics$/i.test(merged.brand)) {
      merged.brand = hostBrand;
    }
  }
  if (!merged.brand) merged.brand = hostBrand;
  return merged;
}

export function parseProductHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  const merged: Partial<ProductDraft> = {};
  fillEmpty(merged, parseAmazon(null, html, pageUrl));
  fillEmpty(merged, parseEtsyFromHtml(html, pageUrl));
  fillEmpty(merged, parseEbayFromHtml(html, pageUrl));
  fillEmpty(merged, parseWalmartFromHtml(html, pageUrl));
  fillEmpty(merged, parseTargetFromHtml(html, pageUrl));
  fillEmpty(merged, parseHepsiburadaFromHtml(html, pageUrl));
  fillEmpty(merged, parseTrendyolFromHtml(html, pageUrl));
  fillEmpty(merged, parseWayfairFromHtml(html, pageUrl));
  fillEmpty(merged, parseUniqloFromHtml(html, pageUrl));
  fillEmpty(merged, parseBagguFromHtml(html, pageUrl));
  fillEmpty(merged, parseCeraveFromHtml(html, pageUrl));
  fillEmpty(merged, parseNeweggFromHtml(html, pageUrl));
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
