import type { ProductDraft } from "./types";

function unescapeImageUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  let next = url.replace(/&amp;/g, "&").replace(/\\u002F/g, "/");
  if (next.startsWith("//")) next = `https:${next}`;
  if (next.startsWith("http://")) next = `https://${next.slice("http://".length)}`;
  if (isJunkImageUrl(next)) return undefined;
  return next;
}

function isJunkImageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (/\.gif(?:$|[?#])/i.test(lower)) return true;
  if (/\/01rmk\+j4pjl/i.test(lower)) return true;
  if (/\/11[a-z0-9+\-]{8,}\.(?:jpg|jpeg|png|webp)/i.test(lower)) return true;
  if (/sprite|1x1|grey-pixel|blank\./i.test(lower)) return true;
  if (/\/(?:transparent|placeholder|pixel)\.(?:gif|png|jpg|jpeg|webp)(?:$|[?#])/i.test(lower)) {
    return true;
  }
  return false;
}

function stripBrokenMarkup(text: string): string {
  return text
    .replace(
      /<\/?(?:span|div|p|br|b|i|em|strong|ul|ol|li|a|h[1-6]|section|article|table|tr|td|th|font|img)\b[^>]*>/gi,
      " ",
    )
    .replace(
      /<\/?(?:span|div|p|br|b|i|em|strong|ul|ol|li|a|h[1-6]|section|article|table|tr|td|th|font|img)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function firstRealImage(candidates: Array<string | undefined>): string | undefined {
  const usable: string[] = [];
  for (const candidate of candidates) {
    const next = unescapeImageUrl(candidate);
    if (next && !usable.includes(next)) usable.push(next);
  }
  if (usable.length === 0) return undefined;
  const ranked = [...usable].sort((a, b) => imageScore(b) - imageScore(a));
  return ranked[0];
}

function imageScore(url: string): number {
  let score = 0;
  if (/_AC_SL\d+/i.test(url)) score += 5;
  if (/_SL\d+/i.test(url)) score += 3;
  if (/\.(jpg|jpeg|png|webp)(?:$|[?#])/i.test(url)) score += 2;
  if (url.length > 80) score += 1;
  return score;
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
  else if (/cad\b/i.test(compact)) currency = "CAD";
  else if (/aud\b|a\$/i.test(compact)) currency = "AUD";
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

function amazonVisibleMoney(block: string): { price?: string; currency?: string } {
  for (const match of block.matchAll(/class="a-price-whole">\s*([^<]+)/gi)) {
    const idx = match.index ?? 0;
    const prefix = block.slice(Math.max(0, idx - 320), idx);
    const listAt = prefix.lastIndexOf("a-text-price");
    const saleAt = Math.max(
      prefix.lastIndexOf("priceToPay"),
      prefix.lastIndexOf("aok-align-center"),
      prefix.lastIndexOf('class="a-price"'),
    );
    if (listAt >= 0 && listAt > saleAt) continue;
    const frac = block.slice(idx, idx + 180).match(/class="a-price-fraction">\s*([^<]+)/i)?.[1];
    const combined = frac
      ? `${match[1].replace(/[^\d]/g, "")}.${frac.replace(/[^\d]/g, "")}`
      : match[1];
    const money = parseMoney(decodeEntities(combined));
    if (money.price) return money;
  }
  const offscreen = block.match(/class="a-offscreen">\s*(\$[^<]+)/i)?.[1];
  if (offscreen) {
    const money = parseMoney(decodeEntities(offscreen));
    if (money.price) return money;
  }
  const display = block.match(/"displayPrice"\s*:\s*"([^"]+)"/)?.[1];
  if (display) {
    const money = parseMoney(decodeEntities(display));
    if (money.price) return money;
  }
  const amount = block.match(/"priceAmount"\s*:\s*([0-9]+(?:\.[0-9]+)?)/)?.[1];
  if (amount) return { price: String(Number.parseFloat(amount)) };
  return {};
}

export function amazonListingUnavailable(html: string): boolean {
  if (/id="outOfStock"/i.test(html)) return true;
  const avail = html.match(/id="availability"[\s\S]{0,2000}/i)?.[0] ?? "";
  return /currently unavailable|unavailable from these sellers|will be back in stock/i.test(avail);
}

export function amazonHost(hostname: string): boolean {
  return /(^|\.)amazon\.(com|com\.tr|co\.uk|de|fr|it|es|ca|com\.mx|com\.au|co\.jp|in|ae|sa|nl|se|pl|eg|sg|com\.be|com\.br)$/i.test(
    hostname,
  );
}

export function dropUnavailableAmazonFallbackPrice(
  html: string,
  pageUrl: URL,
  amazonDraft: Partial<ProductDraft>,
  merged: Partial<ProductDraft>,
): void {
  if (!amazonHost(pageUrl.hostname) || !amazonListingUnavailable(html) || amazonDraft.price) {
    return;
  }
  merged.price = undefined;
  merged.currency = undefined;
}

function listItemTexts(block: string): string[] {
  if (!block) return [];
  return block
    .split(/class="a-list-item"[^>]*>/i)
    .slice(1)
    .map((chunk) =>
      decodeEntities(
        chunk
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      ),
    )
    .filter((line) => line.length >= 8);
}

function unescapeJsonString(value: string): string {
  const decoded = value
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
  return decodeEntities(decoded.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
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
  if (!title) {
    const jsonTitle =
      html.match(/"itemName"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1] ??
      html.match(/"productTitle"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1];
    const cleaned = jsonTitle ? unescapeJsonString(jsonTitle) : "";
    if (cleaned && !/^amazon/i.test(cleaned)) title = cleaned;
  }
  if (title && title.length > 100) {
    const dash = title.indexOf(" - ");
    if (dash >= 24 && dash <= 72) title = title.slice(0, dash).trim();
  }

  const bulletBlock = html.match(/id="feature-bullets"[\s\S]{0,20000}/i)?.[0] ?? "";
  const bulletBlockBtf = html.match(/id="feature-bullets-btf"[\s\S]{0,20000}/i)?.[0] ?? "";
  const bullets = [...listItemTexts(bulletBlock), ...listItemTexts(bulletBlockBtf)].filter(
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
  let description =
    [...new Set([...bullets, ...overviewRows.slice(0, 12), ...detailRows.slice(0, 8), ...factRows.slice(0, 10), ...twisterRows.slice(0, 6), longText, warnText].filter(Boolean))]
      .join(" ")
      .trim() || undefined;
  if (!description) {
    const jsonDesc =
      html.match(/"productDescription"\s*:\s*"((?:\\.|[^"\\]){40,})"/)?.[1] ??
      html.match(/"featureBullets"\s*:\s*"((?:\\.|[^"\\]){40,})"/)?.[1];
    if (jsonDesc) description = unescapeJsonString(jsonDesc).slice(0, 2000) || undefined;
  }
  if (description) description = stripBrokenMarkup(description) || undefined;

  const visitBrand = html.match(/Visit the\s+([^<]{2,80}?)\s+Store/i)?.[1];
  const storeHref = html.match(/href="\/stores\/(?!page\b)([^/?"]+)/i)?.[1];
  const bylineLabeled = html.match(/>(?:Brand|Marka):\s*([^<]{2,80})</i)?.[1];
  let brand = visitBrand
    ? decodeEntities(visitBrand.replace(/\s+/g, " ").trim())
    : storeHref
      ? decodeEntities(storeHref.replace(/([a-z])([A-Z])/g, "$1 $2"))
      : bylineLabeled
        ? decodeEntities(bylineLabeled.replace(/\s+/g, " ").trim())
        : "";
  brand = brand
    .replace(/’u ziyaret edin/gi, "")
    .replace(/^(visit the|brand:|marka:|marque\s*:|marca:)\s*/i, "")
    .replace(/\s+store$/i, "")
    .trim();
  if (/^(page|stores)$/i.test(brand)) brand = "";
  if (!brand) {
    const poBrand = html.match(
      /id="po-brand"[\s\S]{0,400}class="a-span9[\s\S]{0,200}<span[^>]*>\s*([^<]+)/i,
    )?.[1];
    if (poBrand) brand = decodeEntities(poBrand.replace(/\s+/g, " ").trim());
  }
  if (!brand) {
    const browse = html.match(/field-lbr_brands_browse-bin=([^"&]+)/i)?.[1];
    if (browse) brand = decodeEntities(decodeURIComponent(browse.replace(/\+/g, " ")).replace(/\s+/g, " ").trim());
  }
  if (!brand) {
    const byline = html.match(/id="bylineInfo"[^>]*>\s*([^<]+)/i)?.[1];
    if (byline) {
      brand = decodeEntities(byline.replace(/\s+/g, " ").trim())
        .replace(/’u ziyaret edin/gi, "")
        .replace(/^(visit the|brand:|marka:|marque\s*:|marca:)\s*/i, "")
        .replace(/\s+store$/i, "")
        .trim();
      if (/^(page|stores)$/i.test(brand)) brand = "";
    }
  }
  if (/^amazon\s+(echo|alexa|kindle|fire)\b/i.test(brand) || /echo\s*&\s*alexa/i.test(brand)) {
    brand = "";
  }

  let money: { price?: string; currency?: string } = {};
  const buyBox =
    html.match(/id="corePriceDisplay_desktop_feature_div"[\s\S]{0,2500}/i)?.[0] ??
    html.match(/id="corePrice_desktop"[\s\S]{0,2000}/i)?.[0] ??
    "";
  if (buyBox) money = { ...money, ...amazonVisibleMoney(buyBox) };
  const twisterPriceJson = html.match(
    /twister-plus-buying-options-price-data">(\{[\s\S]*?\})<\/div>/i,
  )?.[1];
  if (!money.price && twisterPriceJson) {
    try {
      const parsed = JSON.parse(twisterPriceJson) as Record<string, unknown>;
      const firstGroup = Object.values(parsed)[0];
      const offer = Array.isArray(firstGroup) ? firstGroup[0] : firstGroup;
      if (offer && typeof offer === "object") {
        const row = offer as {
          displayPrice?: string;
          priceAmount?: number;
          currencySymbol?: string;
        };
        if (typeof row.priceAmount === "number" && Number.isFinite(row.priceAmount)) {
          money.price = String(Number.parseFloat(String(row.priceAmount)));
        }
        if (typeof row.displayPrice === "string") {
          const fromDisplay = parseMoney(decodeEntities(row.displayPrice));
          money = {
            price: money.price ?? fromDisplay.price,
            currency: fromDisplay.currency ?? money.currency,
          };
        }
        if (!money.currency && typeof row.currencySymbol === "string") {
          money.currency = parseMoney(row.currencySymbol).currency;
        }
      }
    } catch {
      /* ignore */
    }
  }
  if (!money.price) {
    const toPay =
      html.match(/class="[^"]*priceToPay[^"]*"[\s\S]{0,500}class="a-offscreen">\s*([^<]+)/i)?.[1] ??
      html.match(/apexPriceToPay[\s\S]{0,500}class="a-offscreen">\s*([^<]+)/i)?.[1] ??
      html.match(
        /id="apex_desktop"[\s\S]{0,4000}class="a-price aok-align-center[\s\S]{0,400}class="a-offscreen">\s*([^<]+)/i,
      )?.[1];
    if (toPay) money = { ...money, ...parseMoney(decodeEntities(toPay)) };
  }
  if (!money.price && !amazonListingUnavailable(html)) {
    const visible =
      html.match(/id="(?:corePriceDisplay_desktop_feature_div|apex_desktop|ppd)"[\s\S]{0,12000}/i)?.[0] ??
      "";
    if (visible) money = { ...money, ...amazonVisibleMoney(visible) };
  }
  if (!money.price && !amazonListingUnavailable(html)) {
    const whole = html.match(/class="a-price-whole">\s*([^<]+)/i)?.[1];
    const frac = html.match(/class="a-price-fraction">\s*([^<]+)/i)?.[1];
    if (whole) {
      const combined = frac ? `${whole.replace(/[^\d]/g, "")}.${frac.replace(/[^\d]/g, "")}` : whole;
      money = { ...money, ...parseMoney(decodeEntities(combined)) };
    }
  }
  if (!money.price && !amazonListingUnavailable(html)) {
    const display = html.match(/"displayPrice"\s*:\s*"([^"]+)"/)?.[1];
    if (display) money = { ...money, ...parseMoney(decodeEntities(display)) };
  }
  if (!money.price && !amazonListingUnavailable(html)) {
    for (const match of html.matchAll(/class="a-offscreen">\s*([^<]+)/gi)) {
      const next = parseMoney(decodeEntities(match[1]));
      if (next.price) {
        money = { ...money, ...next };
        break;
      }
    }
  }
  if (!money.price && !amazonListingUnavailable(html)) {
    const jsonAmount = html.match(/"priceAmount"\s*:\s*([0-9]+(?:\.[0-9]+)?)/)?.[1];
    if (jsonAmount) money = { ...money, ...parseMoney(jsonAmount) };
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
    if (/amazon\.com\.tr/i.test(pageUrl.hostname)) money.currency = "TRY";
    else if (/amazon\.co\.uk/i.test(pageUrl.hostname)) money.currency = "GBP";
    else if (/amazon\.(de|fr|it|es|nl)/i.test(pageUrl.hostname)) money.currency = "EUR";
    else if (/amazon\.com(\.|$)/i.test(pageUrl.hostname)) money.currency = "USD";
  }

  const dynUrls: string[] = [];
  for (const dyn of html.matchAll(/data-a-dynamic-image="([^"]+)"/gi)) {
    if (!dyn[1]) continue;
    try {
      const map = JSON.parse(dyn[1].replace(/&quot;/g, '"')) as Record<string, unknown>;
      dynUrls.push(...Object.keys(map));
    } catch {
      /* ignore */
    }
  }
  const mediaImages = [
    ...html.matchAll(/https:\/\/m\.media-amazon\.com\/images\/I\/[^"'\\\s>]+\.(?:jpg|jpeg|png|webp)/gi),
  ].map((m) => m[0]);
  const image_url = firstRealImage([
    html.match(/colorImages[\s\S]{0,4000}?"hiRes"\s*:\s*"(https?:[^"]+|\/\/[^"]+)"/)?.[1],
    html.match(/"hiRes"\s*:\s*"(https?:[^"]+|\/\/[^"]+)"/)?.[1],
    html.match(/data-old-hires="(https?:[^"]+)"/i)?.[1],
    ...dynUrls,
    html.match(/"large"\s*:\s*"(https:[^"]+)"/)?.[1],
    html.match(/"mainUrl"\s*:\s*"(https:[^"]+)"/)?.[1],
    html.match(/"mainImageUrl"\s*:\s*"(https:[^"]+)"/)?.[1],
    html.match(/id="landingImage"[^>]*src="(https:[^"]+)"/i)?.[1],
    html.match(/id="imgBlkFront"[^>]*src="(https:[^"]+)"/i)?.[1],
    html.match(/id="main-image"[^>]*src="(https:[^"]+)"/i)?.[1],
    html.match(/id="ebooksImgBlkFront"[^>]*src="(https:[^"]+)"/i)?.[1],
    html.match(/id="ivLargeImage"[^>]*src="(https:[^"]+)"/i)?.[1],
    html.match(/id="ivThumbs"[\s\S]{0,4000}src="(https:[^"]+media-amazon[^"]+)"/i)?.[1],
    html.match(/id="altImages"[\s\S]{0,4000}src="(https:[^"]+media-amazon[^"]+)"/i)?.[1],
    ...mediaImages,
  ]);

  return {
    title,
    description,
    price: money.price,
    currency: money.currency,
    image_url,
    brand: brand || undefined,
  };
}

export function parseEtsyFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)etsy\.com$/i.test(pageUrl.hostname)) return {};
  const title = html
    .match(/data-buy-box-listing-title[^>]*>\s*([^<]+)/i)?.[1]
    ?.replace(/\s+/g, " ")
    .trim();
  const amount =
    html.match(/product:price:amount["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/content=["']([^"']+)["'][^>]*product:price:amount/i)?.[1];
  const currencyMeta =
    html.match(/product:price:currency["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/content=["']([^"']+)["'][^>]*product:price:currency/i)?.[1];
  const money = parseMoney(decodeEntities(amount ?? ""));
  if (!money.currency && currencyMeta) money.currency = currencyMeta.toUpperCase();
  const shop = html.match(/href="https:\/\/www\.etsy\.com\/shop\/([^"?]+)/i)?.[1];
  const description = html
    .match(/id="wt-content-toggle-product-details-read-more"[^>]*>([\s\S]{40,4000})<\/div>/i)?.[1]
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const image =
    html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];
  return {
    title: title ? decodeEntities(title) : undefined,
    description: description ? decodeEntities(description).slice(0, 2000) : undefined,
    price: money.price,
    currency: money.currency,
    image_url: unescapeImageUrl(image),
    brand: shop ? decodeEntities(shop.replace(/[-_]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")) : undefined,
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
  const currency =
    html.match(/itemprop="priceCurrency"[^>]*content="([^"]+)"/i)?.[1];
  const money = parseMoney(decodeEntities(price ?? ""));
  const image =
    html.match(/itemprop="image"[^>]*src="(https:[^"]+)"/i)?.[1] ??
    html.match(/itemprop="image"[^>]*content="(https:[^"]+)"/i)?.[1];
  const description = html
    .match(/itemprop="description"[^>]*>([\s\S]{40,2500})<\//i)?.[1]
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    description: description ? decodeEntities(description) : undefined,
    price: money.price,
    currency: money.currency ?? (currency ? decodeEntities(currency) : undefined),
    image_url: unescapeImageUrl(image),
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

function metaContent(html: string, property: string): string | undefined {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    html.match(
      new RegExp(
        `(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)`,
        "i",
      ),
    )?.[1] ??
    html.match(
      new RegExp(
        `content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["']`,
        "i",
      ),
    )?.[1]
  );
}

export function parseTargetFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)target\.com$/i.test(pageUrl.hostname)) return {};
  const titleRaw =
    html.match(/data-test=["']product-title["'][^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/itemprop=["']name["'][^>]*>\s*([^<]+)/i)?.[1] ??
    metaContent(html, "og:title")?.replace(/\s+:\s+Target\s*$/i, "");
  const title = titleRaw ? decodeEntities(titleRaw.replace(/\s+/g, " ").trim()) : undefined;
  if (title && /^(undefined|null|nan)$/i.test(title)) return {};
  const price =
    html.match(/data-test=["']product-price["'][^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/"current_retail"\s*:\s*([0-9.]+)/)?.[1] ??
    html.match(/"formatted_current_price"\s*:\s*"([^"]+)"/)?.[1] ??
    html.match(/"regRetail"\s*:\s*([0-9.]+)/)?.[1] ??
    html.match(/\$(\d+(?:\.\d{2})?)\b/)?.[0];
  const money = parseMoney(decodeEntities(price ?? ""));
  const image = metaContent(html, "og:image");
  const brandRaw =
    html.match(/data-test=["']shop-all-brand["'][^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/Shop all\s+([^<]{2,80})/i)?.[1];
  const description = (
    html.match(/data-test=["']item-details-description["'][^>]*>([\s\S]{20,2500})<\//i)?.[1] ??
    metaContent(html, "og:description")
  )
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const brand = brandRaw
    ? decodeEntities(brandRaw.replace(/^shop all\s+/i, "").replace(/\s+/g, " ").trim())
    : undefined;
  return {
    title: title || undefined,
    description: description ? decodeEntities(description) : undefined,
    price: money.price,
    currency: money.price ? money.currency ?? "USD" : undefined,
    image_url: unescapeImageUrl(image),
    brand: brand || undefined,
  };
}

export function parseBestBuyFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)bestbuy\.com$/i.test(pageUrl.hostname)) return {};
  const titleRaw =
    html.match(/class="sku-title"[^>]*>[\s\S]{0,200}?<h1[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/data-testid=["']product-title["'][^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1];
  const title = titleRaw ? decodeEntities(titleRaw.replace(/\s+/g, " ").trim()) : undefined;
  if (title && /^(undefined|null|nan)$/i.test(title)) return {};
  const price =
    html.match(/class="priceView-customer-price"[\s\S]{0,280}<span[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/"customerPrice"\s*:\s*"([0-9.]+)"/)?.[1];
  const money = parseMoney(decodeEntities(price ?? ""));
  const brand =
    html.match(/"brand"\s*:\s*"((?:\\.|[^"\\]){2,60})"/)?.[1] ??
    html.match(/itemprop=["']brand["'][^>]*content=["']([^"']+)/i)?.[1];
  const description = (
    html.match(/class="[^"]*product-description[^"]*"[^>]*>([\s\S]{20,2500})</i)?.[1] ??
    html.match(/property=["']og:description["'][^>]*content=["']([^"']+)/i)?.[1]
  )
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  return {
    title: title || undefined,
    description: description ? decodeEntities(description) : undefined,
    price: money.price,
    currency: money.price ? money.currency ?? "USD" : undefined,
    image_url: unescapeImageUrl(image),
    brand: brand ? unescapeJsonString(brand) : undefined,
  };
}

export function parseNeweggFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)newegg\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/<title[^>]*>([^<]+)/i)?.[1];
  const whole = html.match(/class="price-current_2026"[\s\S]{0,200}<strong>\s*([^<]+)/i)?.[1];
  const frac = html.match(/class="price-current_2026"[\s\S]{0,280}<sup>\s*([^<]+)/i)?.[1];
  const combined = whole
    ? `${whole.replace(/[^\d]/g, "")}${frac ? `.${frac.replace(/[^\d]/g, "")}` : ""}`
    : html.match(/class="price-current[^"]*"[^>]*>\s*\$?\s*<strong>\s*([^<]+)/i)?.[1];
  const money = combined ? parseMoney(combined) : {};
  const cleanedTitle = title
    ? decodeEntities(title.replace(/\s+/g, " ").trim()).replace(/\s+-\s+newegg\.com$/i, "")
    : "";
  const brand =
    html.match(/itemprop=["']brand["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/"brand"\s*:\s*"([^"\\]{2,60})"/)?.[1] ??
    cleanedTitle.replace(/^(used\s*-\s*[^:]+:\s*)/i, "").match(/^([A-Za-z0-9][A-Za-z0-9.+-]{1,30})\s/)?.[1];
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  const descriptionRaw = html
    .match(/id="product-overview"[\s\S]{0,8000}/i)?.[0]
    ?.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
  const description =
    descriptionRaw && !/#overview-content|background:url|Insert SKU/i.test(descriptionRaw)
      ? descriptionRaw
      : undefined;
  return {
    title: cleanedTitle || undefined,
    description: description ? decodeEntities(description) : undefined,
    price: money.price,
    currency: money.currency ?? (money.price ? "USD" : undefined),
    image_url: unescapeImageUrl(image),
    brand: brand ? decodeEntities(brand) : undefined,
  };
}

export function parseWalmartFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)walmart\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/itemprop="name"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/id="main-title"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/"name"\s*:\s*"([^"\\]{8,180})"/)?.[1];
  const price =
    html.match(/itemprop="price"[^>]*content="([^"]+)"/i)?.[1] ??
    html.match(/"currentPrice"\s*:\s*\{\s*"price"\s*:\s*([0-9.]+)/)?.[1];
  const image =
    html.match(/property="og:image"[^>]*content="([^"]+)"/i)?.[1] ??
    html.match(/"thumbnailUrl"\s*:\s*"(https:[^"]+)"/)?.[1];
  const brand = html.match(/"brand"\s*:\s*"([^"\\]{2,80})"/)?.[1];
  const description = html.match(/"shortDescription"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1];
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    description: description ? unescapeJsonString(description).slice(0, 2000) : undefined,
    price: price ? decodeEntities(price) : undefined,
    currency: "USD",
    image_url: unescapeImageUrl(image),
    brand: brand ? unescapeJsonString(brand) : undefined,
  };
}

export function parseShopifyFromHtml(html: string): Partial<ProductDraft> {
  const json =
    html.match(
      /<script[^>]*type=["']application\/json["'][^>]*id=["']ProductJson-[^"']+["'][^>]*>([\s\S]*?)<\/script>/i,
    ) ?? html.match(/id=["']ProductJson-[^"']+["'][^>]*>(\{[\s\S]*?\})<\/script>/i);
  const currency =
    html.match(/Shopify\.currency\s*=\s*\{[^}]*"active"\s*:\s*"([A-Z]{3})"/)?.[1] ??
    html.match(/"currencyCode"\s*:\s*"([A-Z]{3})"/)?.[1] ??
    html.match(/product:price:currency["'][^>]*content=["']([A-Z]{3})/i)?.[1];
  if (!json?.[1]) return currency ? { currency } : {};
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
      currency,
      image_url: image?.startsWith("//") ? `https:${image}` : image,
    };
  } catch {
    return currency ? { currency } : {};
  }
}

export function parseCeraveFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)cerave\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/class="pdp-heading"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/<title[^>]*>([^<]+)/i)?.[1];
  const priceText = html.match(/class="product-details__price"[^>]*>\s*([^<]+)/i)?.[1];
  const money = parseMoney(decodeEntities(priceText ?? ""));
  const image =
    html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/(?:property|name)=["']twitter:image["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/content=["']([^"']+)["'][^>]*(?:property|name)=["']twitter:image["']/i)?.[1];
  const description = html
    .match(/class="product-details__description"[^>]*>([\s\S]{40,2500})/i)?.[1]
    ?.replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    description: description ? decodeEntities(description).slice(0, 2000) : undefined,
    price: money.price,
    currency: money.currency ?? (money.price ? "USD" : undefined),
    image_url: unescapeImageUrl(image),
    brand: "CeraVe",
  };
}

export function parseBagguFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)baggu\.com$/i.test(pageUrl.hostname)) return {};
  const lines = [
    ...html.matchAll(/"text"\s*:\s*"((?:\\.|[^"\\]){12,220})"/g),
  ]
    .map((m) => unescapeJsonString(m[1] ?? ""))
    .filter(
      (line) =>
        line &&
        !/add to cart|free shipping|sign up|newsletter|privacy|cookie/i.test(line) &&
        /bag|hold|ripstop|grocery|nylon|wash|carry|tote|weight|machine/i.test(line),
    );
  const unique = [...new Set(lines)].slice(0, 8);
  return {
    description: unique.length ? unique.join(" ") : undefined,
  };
}

export function parseUniqloFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)uniqlo\.com$/i.test(pageUrl.hostname)) return {};
  const title =
    html.match(/"name"\s*:\s*"(SUPIMA[^"\\]{0,80}|[^"\\]{8,80}T-Shirt)"/)?.[1] ??
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1];
  const shortDescription = html.match(/"shortDescription"\s*:\s*"((?:\\.|[^"\\]){12,400})"/)?.[1];
  const longDescription = html.match(/"longDescription"\s*:\s*"((?:\\.|[^"\\]){20,})"/)?.[1];
  const composition = html.match(/"composition"\s*:\s*"((?:\\.|[^"\\]){8,400})"/)?.[1];
  const description = [longDescription, shortDescription, composition]
    .filter(Boolean)
    .map((part) => unescapeJsonString(part ?? ""))
    .filter((part) => part && !/be the first to shop|new and special deals/i.test(part))
    .filter((part, index, all) => all.indexOf(part) === index)
    .join(" ");
  const priceBlock = html.match(/"prices"\s*:\s*\{\s*"base"\s*:\s*\{[\s\S]{0,240}/)?.[0] ?? "";
  const priceRaw = priceBlock.match(/"value"\s*:\s*([0-9.]+)/)?.[1];
  const amount = priceRaw ? Number.parseFloat(priceRaw) : Number.NaN;
  const price = Number.isFinite(amount) && amount >= 2 ? priceRaw : undefined;
  const currency = priceBlock.match(/"code"\s*:\s*"([A-Z]{3})"/)?.[1];
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  return {
    title: title ? unescapeJsonString(title) : undefined,
    description: description || undefined,
    price: price || undefined,
    currency: currency || (price ? "USD" : undefined),
    image_url: unescapeImageUrl(image),
    brand: "Uniqlo",
  };
}

export function parseNikeFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)nike\.com$/i.test(pageUrl.hostname)) return {};
  const titleRaw =
    html.match(/"fullTitle"\s*:\s*"((?:\\.|[^"\\]){6,160})"/)?.[1] ??
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1];
  const title = titleRaw
    ? unescapeJsonString(titleRaw).replace(/\s+\|\s+Nike.*$/i, "").replace(/\s+/g, " ").trim()
    : undefined;
  const productDescription = html.match(/"productDescription"\s*:\s*"((?:\\.|[^"\\]){20,})"/)?.[1];
  const subtitle = html.match(/"subtitle"\s*:\s*"((?:\\.|[^"\\]){3,80})"/)?.[1];
  const color = html.match(/"colorDescription"\s*:\s*"((?:\\.|[^"\\]){3,80})"/)?.[1];
  const description = [
    productDescription ? unescapeJsonString(productDescription) : "",
    subtitle ? unescapeJsonString(subtitle) : "",
    color ? `Color: ${unescapeJsonString(color)}` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const priceRaw = html.match(/"currentPrice"\s*:\s*([0-9]+(?:\.[0-9]+)?)/)?.[1];
  const amount = priceRaw ? Number.parseFloat(priceRaw) : Number.NaN;
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  const pathLocale = pageUrl.pathname.match(/^\/([a-z]{2})(?:\/|$)/i)?.[1]?.toLowerCase();
  const nikeCurrency =
    pathLocale === "gb"
      ? "GBP"
      : pathLocale && ["fr", "de", "it", "es", "nl"].includes(pathLocale)
        ? "EUR"
        : "USD";
  return {
    title: title || undefined,
    description: description || undefined,
    price: Number.isFinite(amount) && amount > 0 ? String(amount) : undefined,
    currency: Number.isFinite(amount) && amount > 0 ? nikeCurrency : undefined,
    image_url: unescapeImageUrl(image),
    brand: "Nike",
  };
}

function uniqueShort(values: string[], max = 8): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (value && !out.includes(value)) out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

export function parseAppleFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)apple\.com$/i.test(pageUrl.hostname)) return {};
  if (/\/search\//i.test(pageUrl.pathname)) return {};
  const titleRaw =
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/<h1[^>]*>([\s\S]{0,120}?)<\/h1>/i)?.[1];
  const title = titleRaw
    ? decodeEntities(titleRaw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
        .replace(/\s+-\s+Apple\s*$/i, "")
        .replace(/^Buy\s+/i, "")
    : undefined;
  const colors = uniqueShort(
    [...html.matchAll(/class="dimensionColor">\s*([^<]+)/gi)].map((m) =>
      decodeEntities(m[1].replace(/\s+/g, " ").trim()),
    ),
  );
  const capacities = uniqueShort(
    [...html.matchAll(/class="dimensionCapacity">([\s\S]{0,80}?)<\/span>/gi)]
      .map((m) =>
        decodeEntities(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).replace(
          /\s*Footnote.*$/i,
          "",
        ),
      )
      .map((value) => value.replace(/\s+/g, ""))
      .filter((value) => /^\d+(GB|TB)$/i.test(value)),
  );
  const display = html.match(/(\d+(?:\.\d+)?-inch(?:\s+display)?)/i)?.[1];
  const cameraControl = html.match(/Camera Control for [^<]{8,90}/)?.[0];
  const action = html.match(/>(Action button(?:\s+for [^<]{8,70})?)</i)?.[1];
  const parts: string[] = [];
  if (display) {
    parts.push(/display/i.test(display) ? `${display}.` : `${display} display.`);
  }
  if (capacities.length) parts.push(`Storage: ${capacities.join(", ")}.`);
  if (colors.length) parts.push(`Colors: ${colors.join(", ")}.`);
  if (cameraControl && !/^No\s/i.test(cameraControl)) {
    parts.push(`${decodeEntities(cameraControl).replace(/\s+/g, " ").trim()}.`);
  }
  if (action && !/^No\s/i.test(action)) {
    parts.push(`${decodeEntities(action).replace(/\s+/g, " ").trim()}.`);
  }
  const description = parts.join(" ").replace(/\s+/g, " ").trim();
  return {
    title: title || undefined,
    description: description.length >= 20 ? description : undefined,
    brand: "Apple",
  };
}

export function parseIkeaFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/ikea\./i.test(pageUrl.hostname)) return {};
  if (/\/cat\//i.test(pageUrl.pathname) || /\/rooms\//i.test(pageUrl.pathname)) return {};
  const hero = html.match(/class="[^"]*pip-header-section__title--hero[^"]*"[^>]*>\s*([^<]+)/i)?.[1];
  const aside = html.match(
    /class="[^"]*pip-header-section__title--aside[^"]*"[^>]*>\s*([^<]+)/i,
  )?.[1];
  const title = [hero, aside]
    .filter(Boolean)
    .map((part) =>
      decodeEntities((part ?? "").replace(/\s+/g, " ").trim()).replace(/(\d)\s+"$/g, "$1\""),
    )
    .filter(Boolean)
    .join(" — ");
  const integer =
    html.match(/data-testid="(?:pip-)?price-integer"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/class="[^"]*pip-temp-price__integer[^"]*"[^>]*>\s*([^<]+)/i)?.[1];
  const decimal =
    html.match(/data-testid="(?:pip-)?price-decimal"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/class="[^"]*pip-temp-price__decimal[^"]*"[^>]*>\s*([^<]+)/i)?.[1];
  const money = integer
    ? parseMoney(
        `${integer}${decimal ? `.${String(decimal).replace(/[^\d]/g, "")}` : ""}`,
      )
    : {};
  const jsonDescs = [
    ...html.matchAll(/"description"\s*:\s*"((?:\\.|[^"\\]){40,1200})"/g),
  ]
    .map((m) => unescapeJsonString(m[1] ?? ""))
    .filter(
      (text) =>
        text &&
        /max load|recycle|sold separately|easy to assemble|combines with|matches /i.test(text) &&
        !/\$5 off|product reward|bold lamp/i.test(text),
    );
  const details = (
    html.match(/data-testid="pip-product-details"[^>]*>([\s\S]{20,3000})/i)?.[1] ??
    html.match(/class="[^"]*pip-product-details__description[^"]*"[^>]*>([\s\S]{20,3000})/i)?.[1] ??
    jsonDescs[0]
  )
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(
      /\bthe design of this .+? makes it easy to use for various needs and to match with other furnishings in your home\.?\s*/i,
      "",
    )
    .replace(/\beasy to use for various needs\b/gi, "")
    .replace(/\balso matches well with other (?:furnishings|items|products)[^.]{0,80}\.?\s*/gi, "")
    .replace(/\bmay be combined with other products in the /gi, "Combines with other ")
    .replace(/\balso matches well with /gi, "Matches ")
    .replace(/\s+/g, " ")
    .trim();
  const measureBlock = html.match(/pipf-measurements-tab__measurement-list[\s\S]{0,4000}/i)?.[0] ?? "";
  const measures = [
    ...measureBlock.matchAll(
      /pipf-measurements-tab__measurement-name[^>]*>\s*([^<]{2,40})<\/[^>]+>\s*<[^>]*pipf-measurements-tab__measurement-value[^>]*>\s*([^<]{1,40})/gi,
    ),
  ]
    .map((m) => `${decodeEntities(m[1].replace(/\s+/g, " ").trim())}: ${decodeEntities(m[2].replace(/\s+/g, " ").trim())}`)
    .filter((row) => /width|length|height|weight|diameter|thickness|max load/i.test(row));
  const materialBlock =
    html.match(/pipf-product-details__material[\s\S]{0,4000}/i)?.[0] ??
    html.match(/Materials?[\s\S]{0,1500}particleboard[\s\S]{0,800}/i)?.[0] ??
    "";
  const materials = [
    ...(materialBlock || html).matchAll(/\b(particleboard|paper foil|fibreboard|solid wood|tempered glass)\b/gi),
  ]
    .map((m) => m[1].toLowerCase())
    .filter((item, index, all) => all.indexOf(item) === index)
    .slice(0, 4);
  const description = [details, measures.slice(0, 6).join(". "), materials.length ? `Materials: ${materials.join(", ")}.` : ""]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  return {
    title: title || undefined,
    description: description ? decodeEntities(description).slice(0, 2000) : undefined,
    price: money.price,
    currency: money.currency,
    image_url: unescapeImageUrl(image),
    brand: "IKEA",
  };
}

export function parseHepsiburadaFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)hepsiburada\.com$/i.test(pageUrl.hostname)) return {};
  if (!/-(p|pm)-[A-Z0-9]+/i.test(pageUrl.pathname)) return {};
  const title =
    html.match(/"productName"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1] ??
    html.match(/id="product-name"[^>]*>\s*([^<]+)/i)?.[1] ??
    html.match(/property="og:title"[^>]*content="([^"]+)"/i)?.[1];
  const price =
    html.match(/"currentPrice"\s*:\s*\{\s*"value"\s*:\s*([0-9.]+)/)?.[1] ??
    html.match(/itemprop="price"[^>]*content="([^"]+)"/i)?.[1] ??
    html.match(/"order_subtotal"\s*:\s*\[\s*"([0-9.]+)"/)?.[1];
  const brand =
    html.match(/"brandName"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1] ??
    html.match(/itemprop="brand"[^>]*>\s*([^<]+)/i)?.[1];
  const image =
    html.match(/property="og:image"[^>]*content="([^"]+)"/i)?.[1] ??
    html.match(/"mediaList"[\s\S]{0,400}"url"\s*:\s*"(https:[^"]+)"/)?.[1];
  const description = (
    html.match(/id="productDescriptionContent"[^>]*>([\s\S]{12,4000})/i)?.[1] ??
    html.match(/class="[^"]*productDescriptionContent[^"]*"[^>]*>([\s\S]{12,4000})/i)?.[1]
  )
    ?.replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    title: title ? unescapeJsonString(title).replace(/\s+/g, " ").trim() : undefined,
    description: description ? decodeEntities(description) : undefined,
    price: price ? decodeEntities(price) : undefined,
    currency: "TRY",
    image_url: unescapeImageUrl(image),
    brand: brand ? unescapeJsonString(brand) : undefined,
  };
}

export function parseWayfairFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)wayfair\.com$/i.test(pageUrl.hostname)) return {};
  const brand =
    html.match(/data-rtl-id="listingManufacturerName"[^>]*>\s*([^<]{2,80})/i)?.[1] ??
    html.match(/"manufacturerName"\s*:\s*"([^"\\]{2,80})"/)?.[1] ??
    html.match(/manufacturerName&quot;:&quot;([^&]{2,80})&quot;/)?.[1];
  const title =
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1] ??
    html.match(/<title[^>]*>([^<]+)/i)?.[1];
  const image = html.match(/property=["']og:image["'][^>]*content=["']([^"']+)/i)?.[1];
  const price =
    html.match(/"salePrice"\s*:\s*([0-9]+(?:\.[0-9]+)?)/)?.[1] ??
    html.match(/"customerPrice"\s*:\s*([0-9]+(?:\.[0-9]+)?)/)?.[1] ??
    html.match(/data-codeception-id="ProductPrice"[^>]*>\s*([^<]+)/i)?.[1];
  const money = price ? parseMoney(decodeEntities(price)) : {};
  return {
    title: title ? decodeEntities(title.replace(/\s+/g, " ").trim()) : undefined,
    brand: brand ? unescapeJsonString(brand) : undefined,
    image_url: unescapeImageUrl(image),
    price: money.price,
    currency: money.currency ?? (money.price ? "USD" : undefined),
  };
}

export function parseTrendyolFromHtml(html: string, pageUrl: URL): Partial<ProductDraft> {
  if (!/(^|\.)trendyol\.com$/i.test(pageUrl.hostname)) return {};
  const bootIdx = html.search(/__PRODUCT_DETAIL_APP_INITIAL_STATE__/);
  const slice = bootIdx >= 0 ? html.slice(bootIdx, bootIdx + 80_000) : html.slice(0, 80_000);
  const title =
    slice.match(/"name"\s*:\s*"((?:\\.|[^"\\]){6,200})"/)?.[1] ??
    html.match(/property="og:title"[^>]*content="([^"]+)"/i)?.[1];
  const brand =
    slice.match(/"brand"\s*:\s*\{\s*"name"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1] ??
    slice.match(/"brandName"\s*:\s*"((?:\\.|[^"\\])+)"/)?.[1];
  const price =
    slice.match(/"sellingPrice"\s*:\s*\{\s*"value"\s*:\s*([0-9.]+)/)?.[1] ??
    slice.match(/"price"\s*:\s*\{\s*"sellingPrice"\s*:\s*([0-9.]+)/)?.[1] ??
    slice.match(/"salePrice"\s*:\s*([0-9.]+)/)?.[1];
  const image =
    slice.match(/"images"\s*:\s*\[\s*"(\/\/[^"]+|https:[^"]+)"/)?.[1] ??
    html.match(/property="og:image"[^>]*content="([^"]+)"/i)?.[1];
  const description = slice
    .match(/"description"\s*:\s*"((?:\\.|[^"\\]){20,})"/)?.[1]
    ?.replace(/<[^>]+>/g, " ");
  return {
    title: title ? unescapeJsonString(title).replace(/\s+/g, " ").trim() : undefined,
    description: description
      ? unescapeJsonString(description).replace(/\s+/g, " ").trim().slice(0, 2000)
      : undefined,
    price: price || undefined,
    currency: "TRY",
    image_url: unescapeImageUrl(image),
    brand: brand ? unescapeJsonString(brand) : undefined,
  };
}
