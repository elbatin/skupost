import { fetchHtml } from "@/lib/extract/fetch-html";
import { cleanProductTitle, parseProductHtml } from "@/lib/extract/parse";
import { ExtractError, type ProductDraft } from "@/lib/extract/types";

export async function extractProduct(rawUrl: string): Promise<ProductDraft> {
  const { html, finalUrl } = await fetchHtml(rawUrl);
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
  const parsed = parseProductHtml(html, finalUrl);
  const title = parsed.title?.trim() ? cleanProductTitle(parsed.title) : "";
  if (!title) throw new ExtractError("no_title");
  return {
    title,
    description: parsed.description?.trim() || null,
    price: parsed.price?.trim() || null,
    currency: parsed.currency?.trim() || null,
    image_url: parsed.image_url?.trim() || null,
    brand: parsed.brand?.trim() || null,
  };
}

export {
  EXTRACT_MESSAGES,
  EXTRACT_STATUS,
  ExtractError,
  type ExtractErrorCode,
  type ProductDraft,
} from "@/lib/extract/types";
