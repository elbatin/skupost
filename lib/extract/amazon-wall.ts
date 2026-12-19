function decodeHtmlAttr(value: string): string {
  return value
    .replace(/&#047;/g, "/")
    .replace(/&#x2f;/gi, "/")
    .replace(/&amp;/g, "&");
}

export function isAmazonImageCaptcha(html: string): boolean {
  return /id="captchacharacters"/i.test(html);
}

export function isAmazonContinueWall(html: string): boolean {
  if (/id="productTitle"/i.test(html)) return false;
  if (isAmazonImageCaptcha(html)) return false;
  return /validateCaptcha/i.test(html) && /name="amzn"/i.test(html);
}

export function amazonContinueUrl(pageUrl: URL, html: string): URL | null {
  const amzn = html.match(/name="amzn"\s+value="([^"]+)"/i)?.[1];
  if (!amzn) return null;
  const field = html.match(/name="field-keywords"\s+value="([^"]+)"/i)?.[1];
  const actionRaw =
    html.match(/action="([^"]*validateCaptcha[^"]*)"/i)?.[1] ?? "/errors/validateCaptcha";
  let next: URL;
  try {
    next = new URL(decodeHtmlAttr(actionRaw), pageUrl);
  } catch {
    return null;
  }
  if (next.origin !== pageUrl.origin) return null;
  next.search = "";
  next.searchParams.set("amzn", decodeHtmlAttr(amzn));
  next.searchParams.set("amzn-r", `${pageUrl.pathname}${pageUrl.search}`);
  if (field) next.searchParams.set("field-keywords", decodeHtmlAttr(field));
  return next;
}
