export function isHtmlBotWall(html: string): boolean {
  if (/id="productTitle"/i.test(html)) return false;
  if (/(^|\n).{0,200}: Target\s*$/m.test(html.match(/<title[^>]*>([^<]+)/i)?.[1] ?? "") && /property=["']og:title["']/i.test(html)) {
    return false;
  }
  if (/data-test=["']product-title["']/i.test(html) && /target\.com/i.test(html.slice(0, 20_000))) {
    return false;
  }
  const title = html.match(/<title[^>]*>([^<]+)/i)?.[1] ?? "";
  const head = `${title}\n${html.slice(0, 8_000)}`;
  if (
    /robot or human|are you a robot|pardon our interruption|attention required!|datadome|captcha-delivery|validatecaptcha|sorry, you have been blocked|cloudflare ray id|id="captchacharacters"|access to this page has been denied|px-captcha|hang tight|routing to checkout/i.test(
      head,
    )
  ) {
    return true;
  }
  return (
    html.length < 40_000 &&
    /javascript is disabled|enable javascript|please enable js|captcha|robot check|just a moment|opfcaptcha|cf-error-details|correios\.donotsend/i.test(
      html,
    )
  );
}
