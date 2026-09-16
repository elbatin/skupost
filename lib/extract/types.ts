export type ProductDraft = {
  title: string;
  description: string | null;
  price: string | null;
  currency: string | null;
  image_url: string | null;
  brand: string | null;
};

export type ExtractErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "too_many_redirects"
  | "timeout"
  | "too_large"
  | "unsupported_type"
  | "fetch_failed"
  | "blocked_by_site"
  | "no_title"
  | "rate_limited";

export const EXTRACT_MESSAGES: Record<ExtractErrorCode, string> = {
  invalid_url:
    "This link is not a valid web address. Paste a full product page URL, including https://.",
  blocked_address:
    "This address cannot be fetched. Use a public product page on the web.",
  too_many_redirects:
    "This page redirected too many times. Open the final product URL and paste that instead.",
  timeout:
    "The product page took too long to respond. Check the link and try Generate again, or enter the details by hand.",
  too_large: "This page is too large to read. Enter the product details by hand.",
  unsupported_type:
    "This link did not return a web page. Paste a product listing URL, not a homepage, file, or image.",
  fetch_failed:
    "The product page could not be reached. Check the link and try Generate again, or enter the details by hand.",
  blocked_by_site:
    "This shop blocked the read (captcha or login wall). Open Generate, type the name and a short description by hand, then write the posts.",
  no_title:
    "No product name was found. On Amazon, paste the product page URL (it includes /dp/), not a search page. On IKEA, paste a product page (/p/), not a category. Or enter the name by hand.",
  rate_limited:
    "Too many Generate attempts from this network. Wait a minute and try again, or enter the details by hand.",
};

export const EXTRACT_STATUS: Record<ExtractErrorCode, number> = {
  invalid_url: 400,
  blocked_address: 400,
  too_many_redirects: 400,
  timeout: 504,
  too_large: 400,
  unsupported_type: 400,
  fetch_failed: 502,
  blocked_by_site: 403,
  no_title: 422,
  rate_limited: 429,
};

export class ExtractError extends Error {
  constructor(public readonly code: ExtractErrorCode) {
    super(EXTRACT_MESSAGES[code]);
    this.name = "ExtractError";
  }
}
