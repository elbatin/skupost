import { fetchHtml, fetchSameOriginJson } from "./fetch-html";
import { cleanProductTitle, currencyFromHost, finish, isJunkProductTitle, parseProductHtml } from "./parse";
import { ExtractError, type ProductDraft } from "./types";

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
  const handle = pageUrl.pathname.match(/\/products\/([^/?#]+)/i)?.[1];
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
    return {
      title: current.title || product.title,
      description:
        current.description ||
        product.body_html?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      brand: current.brand || product.vendor,
      price: current.price || product.variants?.[0]?.price,
      image_url: current.image_url || (image?.startsWith("//") ? `https:${image}` : image),
      currency: current.currency || currencyFromHost(pageUrl.hostname),
    };
  } catch {
    return current;
  }
}

export async function extractProduct(rawUrl: string): Promise<ProductDraft> {
  const { html, finalUrl } = await fetchHtml(rawUrl);
  if (
    /amazon/i.test(finalUrl.hostname) &&
    (/\/s$/i.test(finalUrl.pathname) || finalUrl.pathname === "/s")
  ) {
    throw new ExtractError("no_title");
  }
  if (/ikea\./i.test(finalUrl.hostname) && /\/cat\//i.test(finalUrl.pathname)) {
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
  try {
    const requested = new URL(rawUrl);
    if (
      /\/products\//i.test(requested.pathname) &&
      (/^\/home\/?$/i.test(finalUrl.pathname) ||
        finalUrl.pathname === "/" ||
        /\/collections\//i.test(finalUrl.pathname) ||
        /\/sale\/?$/i.test(finalUrl.pathname))
    ) {
      throw new ExtractError("no_title");
    }
  } catch (error) {
    if (error instanceof ExtractError) throw error;
  }
  const wall =
    html.length < 40_000 &&
    /javascript is disabled|enable javascript|please enable js|captcha|robot check|validatecaptcha|opfcaptcha|datadome|captcha-delivery|cf-error-details|attention required!|just a moment|sorry, you have been blocked|cloudflare ray id|correios\.donotsend/i.test(
      html,
    );
  const amazonCaptcha =
    /amazon/i.test(finalUrl.hostname) &&
    /id="captchacharacters"/i.test(html) &&
    !/id="productTitle"/i.test(html);
  if ((wall && !/id="productTitle"/i.test(html)) || amazonCaptcha) {
    throw new ExtractError("blocked_by_site");
  }
  let parsed = parseProductHtml(html, finalUrl);
  parsed = finish(await shopifyJsonFill(finalUrl, parsed), finalUrl);
  const draft = asDraft(parsed);
  if (!draft) throw new ExtractError("no_title");
  return draft;
}

export {
  EXTRACT_MESSAGES,
  EXTRACT_STATUS,
  ExtractError,
  type ExtractErrorCode,
  type ProductDraft,
} from "./types";
