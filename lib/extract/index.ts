import { fetchHtml, fetchSameOriginJson } from "./fetch-html";
import { cleanProductTitle, currencyFromHost, isJunkProductTitle, parseProductHtml } from "./parse";
import { ExtractError, type ProductDraft } from "./types";

function asDraft(parsed: Partial<ProductDraft>): ProductDraft | null {
  const title = parsed.title?.trim() ? cleanProductTitle(parsed.title) : "";
  if (!title || isJunkProductTitle(title)) return null;
  return {
    title,
    description: parsed.description?.trim() || null,
    price: parsed.price?.trim() || null,
    currency: parsed.currency?.trim() || null,
    image_url: parsed.image_url?.trim() || null,
    brand: parsed.brand?.trim() || null,
  };
}

async function shopifyJsonFill(
  pageUrl: URL,
  current: Partial<ProductDraft>,
): Promise<Partial<ProductDraft>> {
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
    return {
      title: current.title || product.title,
      description:
        current.description ||
        product.body_html?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
      brand: current.brand || product.vendor,
      price: current.price || product.variants?.[0]?.price,
      image_url: current.image_url || product.images?.[0]?.src,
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
  const wall = /javascript is disabled|enable javascript|captcha|robot check|validatecaptcha|opfcaptcha/i.test(
    html,
  );
  const amazonCaptcha =
    /amazon/i.test(finalUrl.hostname) &&
    /id="captchacharacters"/i.test(html) &&
    !/id="productTitle"/i.test(html);
  if ((wall && html.length < 20_000) || amazonCaptcha) {
    throw new ExtractError("blocked_by_site");
  }
  let parsed = parseProductHtml(html, finalUrl);
  parsed = await shopifyJsonFill(finalUrl, parsed);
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
