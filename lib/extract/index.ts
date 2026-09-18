import { fetchHtml, fetchSameOriginJson } from "./fetch-html";
import { isHtmlBotWall } from "./bot-wall";
import { isHandEntryHost, extractFailureCode } from "./hand-entry";
import { formatShopPrice, pickUniqloAmount } from "./currency";
import { cleanProductTitle, currencyFromHost, finish, isJunkProductTitle, parseProductHtml } from "./parse";
import { isLostProductPage } from "./lost-page";
import { shopifyHandleFromHtml, shopifyProductHandle } from "./shopify-handle";
import { ExtractError, type ExtractErrorCode, type ProductDraft } from "./types";

function failExtract(hostname: string, fallback: ExtractErrorCode = "no_title"): never {
  throw new ExtractError(extractFailureCode(hostname, fallback));
}

function asDraft(parsed: Partial<ProductDraft>): ProductDraft | null {
  const title = parsed.title?.trim() ? cleanProductTitle(parsed.title) : "";
  if (!title || isJunkProductTitle(title)) return null;
  return {
    title,
    description: parsed.description?.trim() || null,
    price: parsed.price?.trim() || null,
    currency: parsed.price?.trim() ? parsed.currency?.trim() || null : null,
    image_url: parsed.image_url?.trim() || null,
    brand: parsed.brand?.trim() || null,
  };
}

async function shopifyJsonFill(
  pageUrl: URL,
  current: Partial<ProductDraft>,
): Promise<Partial<ProductDraft>> {
  if (current.title && current.price && current.description && current.image_url) {
    return current;
  }
  const handle = shopifyProductHandle(pageUrl.pathname);
  if (!handle) return current;
  try {
    const payload = (await fetchSameOriginJson(
      pageUrl,
      `/products/${handle}.json`,
      AbortSignal.timeout(8000),
    )) as {
      product?: {
        title?: string;
        body_html?: string;
        vendor?: string;
        images?: Array<{ src?: string }>;
        variants?: Array<{ price?: string }>;
      };
    } | null;
    const product = payload?.product;
    if (!product) return current;
    const image = product.images?.[0]?.src;
    const rawPrice = product.variants?.[0]?.price;
    const parsedPrice = rawPrice != null ? Number.parseFloat(String(rawPrice)) : Number.NaN;
    return {
      title: current.title || product.title,
      description:
        current.description ||
        product.body_html?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      brand: current.brand || product.vendor,
      price: current.price || formatShopPrice(parsedPrice),
      image_url: current.image_url || (image?.startsWith("//") ? `https:${image}` : image),
      currency: current.currency || (Number.isFinite(parsedPrice) ? currencyFromHost(pageUrl.hostname) : undefined),
    };
  } catch {
    return current;
  }
}

async function uniqloJsonFill(
  pageUrl: URL,
  current: Partial<ProductDraft>,
): Promise<Partial<ProductDraft>> {
  if (!/(^|\.)uniqlo\.com$/i.test(pageUrl.hostname)) return current;
  if (current.title && current.price && current.description && current.image_url) return current;
  const loc = pageUrl.pathname.match(/^\/([a-z]{2})\/([a-z]{2})\//i);
  const productId = pageUrl.pathname.match(/\/products\/(E\d+-\d+)/i)?.[1];
  if (!loc || !productId) return current;
  const group = pageUrl.pathname.match(/\/products\/E\d+-\d+\/(\d{2})(?:\/|$)/i)?.[1] ?? "00";
  try {
    const payload = (await fetchSameOriginJson(
      pageUrl,
      `/${loc[1]}/api/commerce/v5/${loc[2]}/products/${productId}/price-groups/${group}/details?imageRatio=3x4`,
      AbortSignal.timeout(8000),
    )) as {
      result?: {
        name?: string;
        shortDescription?: string;
        longDescription?: string;
        composition?: string;
        images?: { main?: Record<string, { image?: string }> };
        prices?: {
          base?: { value?: number; currency?: { code?: string } };
          promo?: { value?: number } | null;
        };
      };
    } | null;
    const result = payload?.result;
    if (!result) return current;
    const amount = pickUniqloAmount(result.prices?.promo?.value, result.prices?.base?.value);
    const description = [result.longDescription, result.shortDescription, result.composition]
      .filter((part): part is string => Boolean(part))
      .map((part) => part.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
      .filter((part) => part && !/be the first to shop|new and special deals/i.test(part))
      .filter((part, index, all) => all.indexOf(part) === index)
      .join(" ");
    const images = result.images?.main;
    const imageFromJson =
      images && typeof images === "object"
        ? Object.values(images).find((entry) => entry?.image?.startsWith("http"))?.image
        : undefined;
    return {
      title: current.title || result.name,
      description: current.description || description || undefined,
      price: current.price || (amount != null ? formatShopPrice(amount) : undefined),
      currency:
        current.currency ||
        (amount != null ? result.prices?.base?.currency?.code : undefined),
      image_url: current.image_url || imageFromJson,
      brand: current.brand || "Uniqlo",
    };
  } catch {
    return current;
  }
}

async function draftFromShopifyJson(pageUrl: URL): Promise<ProductDraft | null> {
  if (isHandEntryHost(pageUrl.hostname)) return null;
  return asDraft(finish(await shopifyJsonFill(pageUrl, {}), pageUrl));
}

async function draftFromUniqloJson(pageUrl: URL): Promise<ProductDraft | null> {
  return asDraft(finish(await uniqloJsonFill(pageUrl, {}), pageUrl));
}

async function draftFromPublicJson(pageUrl: URL): Promise<ProductDraft | null> {
  return (await draftFromShopifyJson(pageUrl)) ?? (await draftFromUniqloJson(pageUrl));
}

async function draftFromCollectionHtml(
  requested: URL,
  html: string,
): Promise<ProductDraft | null> {
  if (isHandEntryHost(requested.hostname)) return null;
  const requestedHandle = shopifyProductHandle(requested.pathname);
  const handle = shopifyHandleFromHtml(html, requestedHandle);
  if (!handle) return null;
  const productUrl = new URL(`/products/${handle}`, requested.origin);
  return asDraft(finish(await shopifyJsonFill(productUrl, {}), productUrl));
}

export async function extractProduct(rawUrl: string): Promise<ProductDraft> {
  let requested: URL;
  try {
    requested = new URL(rawUrl);
  } catch {
    throw new ExtractError("invalid_url");
  }
  let html: string;
  let finalUrl: URL;
  try {
    ({ html, finalUrl } = await fetchHtml(rawUrl));
  } catch (error) {
    if (
      error instanceof ExtractError &&
      (error.code === "no_title" ||
        error.code === "blocked_by_site" ||
        error.code === "fetch_failed" ||
        error.code === "timeout")
    ) {
      const fromJson = await draftFromPublicJson(requested);
      if (fromJson) return fromJson;
      failExtract(requested.hostname, error.code);
    }
    throw error;
  }
  if (
    /amazon/i.test(finalUrl.hostname) &&
    (/\/s$/i.test(finalUrl.pathname) || finalUrl.pathname === "/s")
  ) {
    throw new ExtractError("no_title");
  }
  if (/apple\.com$/i.test(finalUrl.hostname) && /\/search\//i.test(finalUrl.pathname)) {
    throw new ExtractError("no_title");
  }
  if (/gap\.com$/i.test(finalUrl.hostname) && /franchiseLanding/i.test(finalUrl.pathname)) {
    throw new ExtractError("no_title");
  }
  if (/jcrew\.com$/i.test(finalUrl.hostname) && /\/categories\//i.test(finalUrl.pathname)) {
    throw new ExtractError("no_title");
  }
  if (isLostProductPage(requested, finalUrl)) {
    const fromJson =
      (await draftFromPublicJson(requested)) ?? (await draftFromCollectionHtml(requested, html));
    if (fromJson) return fromJson;
    failExtract(requested.hostname);
  }
  const amazonCaptcha =
    /amazon/i.test(finalUrl.hostname) &&
    /id="captchacharacters"/i.test(html) &&
    !/id="productTitle"/i.test(html);
  if (isHtmlBotWall(html) || amazonCaptcha) {
    if (!amazonCaptcha) {
      const fromJson =
        (await draftFromPublicJson(finalUrl)) ?? (await draftFromPublicJson(requested));
      if (fromJson) return fromJson;
    }
    throw new ExtractError("blocked_by_site");
  }
  let parsed = parseProductHtml(html, finalUrl);
  parsed = finish(await shopifyJsonFill(finalUrl, parsed), finalUrl);
  parsed = finish(await uniqloJsonFill(finalUrl, parsed), finalUrl);
  const draft = asDraft(parsed);
  if (!draft) {
    const fromJson =
      (await draftFromPublicJson(finalUrl)) ?? (await draftFromPublicJson(requested));
    if (fromJson) return fromJson;
    if (
      /amazon/i.test(requested.hostname) &&
      /\/dp\//i.test(requested.pathname) &&
      !(/\/s$/i.test(finalUrl.pathname) || finalUrl.pathname === "/s")
    ) {
      throw new ExtractError("blocked_by_site");
    }
    failExtract(requested.hostname);
  }
  return draft;
}

export {
  EXTRACT_MESSAGES,
  EXTRACT_STATUS,
  ExtractError,
  type ExtractErrorCode,
  type ProductDraft,
} from "./types";
