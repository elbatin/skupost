import type { ProductDraft } from "./types";

function unescapeImageUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let next = url.replace(/&amp;/g, "&").replace(/\\u002F/g, "/");
  if (next.startsWith("//")) next = `https:${next}`;
  if (next.startsWith("http://")) next = `https://${next.slice("http://".length)}`;
  return next;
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

function parseMoney(raw: string): { price?: string; currency?: string } {
  const compact = raw.replace(/\s+/g, " ").trim();
  if (!compact) return {};
  let currency: string | undefined;
  if (/₺|tl\b|try\b/i.test(compact)) currency = "TRY";
  else if (/\$|usd\b/i.test(compact)) currency = "USD";
  else if (/€|eur\b/i.test(compact)) currency = "EUR";
  else if (/£|gbp\b/i.test(compact)) currency = "GBP";
  const digits = compact.replace(/[^\d,.]/g, "");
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

function amazonHost(hostname: string): boolean {
  return /(^|\.)amazon\.(com|com\.tr|co\.uk|de|fr|it|es|ca|com\.mx|com\.au|co\.jp|in|ae|sa|nl|se|pl|eg|sg|com\.be|com\.br)$/i.test(
    hostname,
  );
}

export function parseAmazon(
  _document: Document | null,
  html: string,
  pageUrl: URL,
): Partial<ProductDraft> {
  if (!amazonHost(pageUrl.hostname)) return {};

  const titleMatch = html.match(/id="productTitle"[^>]*>\s*([^<]+)/i);
  let title = titleMatch?.[1]
    ? decodeEntities(titleMatch[1].replace(/\s+/g, " ").trim())
    : undefined;
  if (!title) {
    const alt = html.match(/id="title"[^>]*>\s*([^<]{8,120})/i)?.[1];
    const cleaned = alt ? decodeEntities(alt.replace(/\s+/g, " ").trim()) : "";
    if (cleaned && !/^amazon/i.test(cleaned)) title = cleaned;
  }

  const bulletBlock = html.match(/id="feature-bullets"[\s\S]{0,20000}/i)?.[0] ?? "";
  const bulletBlockBtf = html.match(/id="feature-bullets-btf"[\s\S]{0,20000}/i)?.[0] ?? "";
  const bullets = [...bulletBlock.matchAll(/class="a-list-item">\s*([^<]{8,})/gi), ...bulletBlockBtf.matchAll(/class="a-list-item">\s*([^<]{8,})/gi)]
    .map((m) => decodeEntities(m[1].replace(/\s+/g, " ").trim()))
    .filter(
      (line) =>
        !/javascript|see more|see less|read more|daha fazla|devamını oku|aşağıdaki|make sure this fits|ürünün bu|expander|by placing your order|sipariş vererek|click to|tıklayın/i.test(
          line,
        ),
    );
  const overviewBlock = html.match(/id="productOverview_feature_div"[\s\S]{0,25000}/i)?.[0] ?? "";
  const overviewRows = [
    ...overviewBlock.matchAll(
      /<td[^>]*class="[^"]*a-span3[^"]*"[^>]*>[\s\S]*?<span[^>]*>\s*([^<]+)<\/span>[\s\S]*?<td[^>]*class="[^"]*a-span9[^"]*"[^>]*>[\s\S]*?<span[^>]*>\s*([^<]+)/gi,
    ),
  ].map((m) => `${decodeEntities(m[1].replace(/\s+/g, " ").trim())}: ${decodeEntities(m[2].replace(/\s+/g, " ").trim())}`);
  const detailBlock = html.match(/id="prodDetails"[\s\S]{0,30000}/i)?.[0] ?? "";
  const detailRows = [
    ...detailBlock.matchAll(/<th[^>]*>\s*([^<]{2,80})<\/th>\s*<td[^>]*>\s*([^<]{1,120})/gi),
  ]
    .map((m) => `${decodeEntities(m[1].replace(/\s+/g, " ").trim())}: ${decodeEntities(m[2].replace(/\s+/g, " ").trim())}`)
    .filter((row) => !/customer reviews|best sellers rank|date first available/i.test(row));
  const factsBlock = html.match(/id="productFactsDesktop_feature_div"[\s\S]{0,20000}/i)?.[0] ?? "";
  const factRows = [
    ...factsBlock.matchAll(
      /class="a-color-base">\s*([^<]{2,60})<\/span>[\s\S]{0,200}class="a-color-base">\s*([^<]{1,80})/gi,
    ),
  ].map((m) => `${decodeEntities(m[1].replace(/\s+/g, " ").trim())}: ${decodeEntities(m[2].replace(/\s+/g, " ").trim())}`);
  const twisterBlock = html.match(/id="twister"[^>]*>[\s\S]{0,15000}/i)?.[0] ?? "";
  const twisterRows = [
    ...twisterBlock.matchAll(
      /class="a-form-label">\s*([^<]{2,40})[\s\S]{0,80}class="selection">\s*([^<]{1,60})/gi,
    ),
  ].map((m) => `${decodeEntities(m[1].replace(/\s+/g, " ").trim())}: ${decodeEntities(m[2].replace(/\s+/g, " ").trim())}`);
  const longHtml =
    html.match(/id="productDescription"[\s\S]{0,20000}/i)?.[0] ??
    html.match(/id="aplus_feature_div"[\s\S]{0,25000}/i)?.[0] ??
    html.match(/id="aplus"[\s\S]{0,20000}/i)?.[0] ??
    html.match(/class="aplus-v2[\s\S]{0,25000}/i)?.[0] ??
    "";
  const longText = decodeEntities(
    longHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<img[^>]*>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ).slice(0, 1200);
  const warnHtml = html.match(/id="important-information"[\s\S]{0,15000}/i)?.[0] ?? "";
  const warnText = decodeEntities(
    warnHtml
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  ).slice(0, 400);
  const description =
    [...new Set([...bullets, ...overviewRows.slice(0, 12), ...detailRows.slice(0, 8), ...factRows.slice(0, 10), ...twisterRows.slice(0, 6), longText, warnText].filter(Boolean))]
      .join(" ")
      .trim() || undefined;

  const storeHref = html.match(/href="\/stores\/([^/?"]+)/i);
  const bylineInner = html.match(/id="bylineInfo"[^>]*>\s*([^<]+)/i)?.[1];
  let brand = storeHref?.[1]
    ? decodeEntities(storeHref[1].replace(/([a-z])([A-Z])/g, "$1 $2"))
    : bylineInner
      ? decodeEntities(bylineInner.replace(/\s+/g, " ").trim())
      : "";
  brand = brand
    .replace(/’u ziyaret edin/gi, "")
    .replace(/^(visit the|brand:|marka:|marque\s*:|marca:)\s*/i, "")
    .replace(/\s+store$/i, "")
    .trim();
  if (!brand) {
    const poBrand = html.match(
      /id="po-brand"[\s\S]{0,400}class="a-span9[\s\S]{0,200}<span[^>]*>\s*([^<]+)/i,
    )?.[1];
    if (poBrand) brand = decodeEntities(poBrand.replace(/\s+/g, " ").trim());
  }

  const offscreen = html.match(/class="a-offscreen">\s*([^<]+)/i)?.[1] ?? "";
  let money = parseMoney(decodeEntities(offscreen));
  const amountMatch = html.match(/"priceAmount"\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
  if (!money.price && amountMatch) money = { ...money, price: amountMatch[1] };
  if (!money.price) {
    const display = html.match(/"displayPrice"\s*:\s*"([^"]+)"/)?.[1];
    if (display) money = { ...money, ...parseMoney(decodeEntities(display)) };
  }
  if (!money.price) {
    const whole = html.match(/class="a-price-whole">\s*([^<]+)/i)?.[1];
    const frac = html.match(/class="a-price-fraction">\s*([^<]+)/i)?.[1];
    if (whole) {
      const combined = frac ? `${whole.replace(/[^\d]/g, "")}.${frac.replace(/[^\d]/g, "")}` : whole;
      money = { ...money, ...parseMoney(decodeEntities(combined)) };
    }
  }
  if (!money.currency) {
    const code = html.match(/"currencyCode"\s*:\s*"([A-Z]{3})"/)?.[1];
    if (code) money.currency = code;
  }
  if (!money.currency) {
    const symbol = html.match(/class="a-price-symbol">\s*([^<]+)/i)?.[1] ?? "";
    const fromSymbol = parseMoney(decodeEntities(symbol));
    if (fromSymbol.currency) money.currency = fromSymbol.currency;
  }
  if (!money.currency) {
    if (/amazon\.com\.tr/i.test(pageUrl.hostname) || /₺|TL/i.test(offscreen)) money.currency = "TRY";
    else if (/amazon\.co\.uk/i.test(pageUrl.hostname)) money.currency = "GBP";
    else if (/amazon\.(de|fr|it|es|nl)/i.test(pageUrl.hostname)) money.currency = "EUR";
    else if (/amazon\.com(\.|$)/i.test(pageUrl.hostname)) money.currency = "USD";
  }

  const hiRes = html.match(/"hiRes"\s*:\s*"(https?:[^"]+|\/\/[^"]+)"/);
  let image_url = hiRes ? hiRes[1] : undefined;
  if (!image_url) {
    const oldHi = html.match(/data-old-hires="(https?:[^"]+)"/i);
    image_url = oldHi?.[1]?.replace(/&amp;/g, "&");
  }
  if (!image_url) {
    const dyn = html.match(/data-a-dynamic-image="([^"]+)"/i);
    if (dyn?.[1]) {
      try {
        const map = JSON.parse(dyn[1].replace(/&quot;/g, '"')) as Record<string, unknown>;
        const first = Object.keys(map)[0];
        if (first?.startsWith("http")) image_url = first;
      } catch {
        /* ignore */
      }
    }
  }
  if (!image_url) {
    const large = html.match(/"large"\s*:\s*"(https:[^"]+)"/);
    image_url = large?.[1]?.replace(/\\u002F/g, "/");
  }
  if (!image_url) {
    const main = html.match(/"mainUrl"\s*:\s*"(https:[^"]+)"/) ?? html.match(/"mainImageUrl"\s*:\s*"(https:[^"]+)"/);
    image_url = (main?.[1] ?? main?.[2])?.replace(/\\u002F/g, "/");
  }
  if (!image_url) {
    image_url =
      html.match(/id="landingImage"[^>]*src="(https:[^"]+)"/i)?.[1] ??
      html.match(/id="imgBlkFront"[^>]*src="(https:[^"]+)"/i)?.[1] ??
      html.match(/id="main-image"[^>]*src="(https:[^"]+)"/i)?.[1] ??
      html.match(/id="ebooksImgBlkFront"[^>]*src="(https:[^"]+)"/i)?.[1] ??
      html.match(/id="ivLargeImage"[^>]*src="(https:[^"]+)"/i)?.[1] ??
      html.match(/id="altImages"[\s\S]{0,4000}src="(https:[^"]+media-amazon[^"]+)"/i)?.[1];
  }

  return {
    title,
    description,
    price: money.price,
    currency: money.currency,
    image_url: unescapeImageUrl(image_url),
    brand: brand || undefined,
  };
}

export function parseEtsyFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)etsy\.com$/i.test(pageUrl.hostname)) return {};
  const title = html
    .match(/data-buy-box-listing-title[^>]*>\s*([^<]+)/i)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();
  const priceText =
    html.match(/product:price:amount["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/content=["']([^"']+)["'][^>]*product:price:amount/i)?.[1] ??
    "";
  const money = parseMoney(decodeEntities(priceText));
  const shop = html.match(/href="https:\/\/www\.etsy\.com\/shop\/([^"?]+)/i)?.[1];
  return {
    title: title ? decodeEntities(title) : undefined,
    price: money.price,
    currency: money.currency,
    brand: shop ? decodeEntities(shop.replace(/[-_]/g, " ")) : undefined,
  };
}

export function parseEbayFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)ebay\.(com|co\.uk|de|fr|it|es|ca|com\.au)$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/id="x-item-title-label"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/itemprop="name"[^>]*content="([^"]+)"/i)?.[1];
  const price =
    html.match(/itemprop="price"[^>]*content="([^"]+)"/i)?.[1] ??
    html.match(/class="x-price-primary[\s\S]{0,200}class="ux-textspans">([^<]+)/i)?.[1];
  const money = parseMoney(decodeEntities(price ?? ""));
  const image = html.match(/itemprop="image"[^>]*src="(https:[^"]+)"/i)?.[1];
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    price: money.price,
    currency: money.currency,
    image_url: image,
  };
}

export function parseItempropFromHtml(html: string): Partial<ProductDraft> {
  const pick = (prop: string) =>
    html.match(new RegExp(`itemprop=["']${prop}["'][^>]*content=["']([^"']+)["']`, "i"))?.[1] ??
    html.match(new RegExp(`content=["']([^"']+)["'][^>]*itemprop=["']${prop}["']`, "i"))?.[1];
  const name =
    pick("name") ??
    html.match(/itemprop=["']name["'][^>]*>\s*([^<]+)/i)?.[1];
  const description = pick("description");
  const price = pick("price") ?? pick("lowPrice");
  const currency = pick("priceCurrency");
  const brand = pick("brand");
  const image = pick("image");
  return {
    title: name ? decodeEntities(name.replace(/\s+/g, " ").trim()) : undefined,
    description: description ? decodeEntities(description) : undefined,
    price: price ? decodeEntities(price) : undefined,
    currency: currency ? decodeEntities(currency) : undefined,
    brand: brand ? decodeEntities(brand) : undefined,
    image_url: image,
  };
}

export function parseTargetFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)target\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/data-test=["']product-title["'][^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/itemprop=["']name["'][^>]*>\s*([^<]+)/i)?.[1];
  const price = html.match(/data-test=["']product-price["'][^>]*>\s*([^<]+)/i)?.[1];
  const money = parseMoney(decodeEntities(price ?? ""));
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  const brand = html.match(/data-test=["']shop-all-brand["'][^>]*>\s*([^<]+)/i)?.[1];
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    price: money.price,
    currency: money.currency ?? "USD",
    image_url: image,
    brand: brand ? decodeEntities(brand.replace(/\s+/g, " ").trim()) : undefined,
  };
}

export function parseWalmartFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)walmart\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/itemprop="name"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/id="main-title"[^>]*>\s*([^<]+)/i)?.[1];
  const price = html.match(/itemprop="price"[^>]*content="([^"]+)"/i)?.[1];
  const image = html.match(/property="og:image"[^>]*content="([^"]+)"/i)?.[1];
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    price: price ? decodeEntities(price) : undefined,
    currency: "USD",
    image_url: image,
  };
}

export function parseShopifyFromHtml(html: string): Partial<ProductDraft> {
  const json =
    html.match(
      /<script[^>]*type=["']application\/json["'][^>]*id=["']ProductJson-[^"']+["'][^>]*>([\s\S]*?)<\/script>/i,
    ) ?? html.match(/id=["']ProductJson-[^"']+["'][^>]*>(\{[\s\S]*?\})<\/script>/i);
  if (!json?.[1]) return {};
  try {
    const data = JSON.parse(json[1]) as {
      title?: string;
      description?: string;
      vendor?: string;
      price?: number | string;
      featured_image?: string;
    };
    const priceRaw = data.price;
    const price =
      typeof priceRaw === "number"
        ? String(priceRaw > 999 ? priceRaw / 100 : priceRaw)
        : typeof priceRaw === "string"
          ? priceRaw
          : undefined;
    const image = data.featured_image;
    return {
      title: data.title,
      description: data.description?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      brand: data.vendor,
      price,
      image_url: image?.startsWith("//") ? `https:${image}` : image,
    };
  } catch {
    return {};
  }
}
