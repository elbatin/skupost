export function isHepsiburadaProductPath(pathname: string): boolean {
  return /-(p|pm)-[A-Z0-9]+/i.test(pathname);
}

export function isLostProductPage(requested: URL, finalUrl: URL): boolean {
  if (/ikea\./i.test(finalUrl.hostname) && /\/cat\//i.test(finalUrl.pathname)) return true;
  if (
    /ikea\./i.test(requested.hostname) &&
    /\/p\//i.test(requested.pathname) &&
    !/\/p\//i.test(finalUrl.pathname)
  ) {
    return true;
  }
  if (
    /hepsiburada/i.test(requested.hostname) &&
    isHepsiburadaProductPath(requested.pathname) &&
    !isHepsiburadaProductPath(finalUrl.pathname)
  ) {
    return true;
  }
  if (
    /\/products\//i.test(requested.pathname) &&
    (/^\/home\/?$/i.test(finalUrl.pathname) ||
      finalUrl.pathname === "/" ||
      /\/collections\//i.test(finalUrl.pathname) ||
      /\/sale\/?$/i.test(finalUrl.pathname))
  ) {
    return true;
  }
  if (/gap\.com$/i.test(finalUrl.hostname) && /franchiseLanding/i.test(finalUrl.pathname)) {
    return true;
  }
  if (
    /lululemon\.com$/i.test(requested.hostname) &&
    /\/p\//i.test(requested.pathname) &&
    !/\/p\//i.test(finalUrl.pathname)
  ) {
    return true;
  }
  return false;
}
