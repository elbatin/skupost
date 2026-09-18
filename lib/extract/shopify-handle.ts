export function shopifyProductHandle(pathname: string): string | undefined {
  const fromProducts = pathname.match(/\/products\/([^/?#]+)/i)?.[1];
  if (fromProducts) {
    try {
      return decodeURIComponent(fromProducts).replace(/\.json$/i, "");
    } catch {
      return fromProducts.replace(/\.json$/i, "");
    }
  }
  if (/\/(collections|pages|blogs|cart|account|search)\//i.test(pathname)) {
    return undefined;
  }
  const leaf = pathname.match(/\/([A-Za-z0-9][A-Za-z0-9-]{2,})(?:\.html)?\/?$/i)?.[1];
  if (!leaf) return undefined;
  if (/^(products|collections|pages|cart|account|search|blogs|cdn)$/i.test(leaf)) {
    return undefined;
  }
  return leaf;
}

export function shopifyHandleFromHtml(html: string, requestedHandle?: string): string | undefined {
  const handles = [
    ...html.matchAll(/href=["'](\/products\/[^"'?#]+)/gi),
    ...html.matchAll(/"url"\s*:\s*"(\/products\/[^"?#"]+)/gi),
  ]
    .map((match) => shopifyProductHandle(match[1] ?? ""))
    .filter((handle): handle is string => Boolean(handle));
  if (handles.length === 0) return undefined;
  if (requestedHandle) {
    const needle = requestedHandle.toLowerCase();
    const exact = handles.find((handle) => handle.toLowerCase() === needle);
    if (exact) return exact;
    const prefixed = handles.find(
      (handle) =>
        handle.toLowerCase().startsWith(`${needle}-`) ||
        handle.toLowerCase().startsWith(`${needle}_`),
    );
    if (prefixed) return prefixed;
  }
  return handles[0];
}
