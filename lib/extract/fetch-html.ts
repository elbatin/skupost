import { lookup as dnsLookup } from "node:dns";
import { Agent, fetch as undiciFetch } from "undici";
import { amazonProductUrl } from "./amazon-url";
import { amazonContinueUrl, isAmazonContinueWall, isAmazonImageCaptcha } from "./amazon-wall";
import { isHtmlBotWall } from "./bot-wall";
import { isHandEntryHost } from "./hand-entry";
import { ExtractError } from "./types";
import {
  assertPublicHostname,
  isBlockedAddress,
  parsePublicHttpUrl,
  resolvePublicAddresses,
} from "./ssrf";

const MAX_BYTES = 4_194_304;
const TIMEOUT_MS = 18_000;
const MAX_REDIRECTS = 8;
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
type HeaderProfile = "browser" | "plain";
type CookieJar = Map<string, string>;

function requestHeaders(
  url: URL,
  profile: HeaderProfile,
  jar: CookieJar,
  referer?: string,
): Record<string, string> {
  const lang = url.hostname.endsWith(".tr")
    ? "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7"
    : "en-US,en;q=0.9";
  const headers: Record<string, string> = {
    "user-agent": BROWSER_UA,
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": lang,
    "accept-encoding": "gzip, deflate",
    "cache-control": "no-cache",
  };
  const cookie = cookieHeader(jar);
  if (cookie) headers.cookie = cookie;
  if (referer) headers.referer = referer;
  if (profile === "browser") {
    headers["upgrade-insecure-requests"] = "1";
    if (!headers.referer && /(^|\.)amazon\./i.test(url.hostname)) {
      headers.referer = `${url.origin}/`;
    }
  }
  return headers;
}

function applySetCookie(jar: CookieJar, response: Response): void {
  const cookies =
    typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  for (const raw of cookies) {
    const pair = raw.split(";", 1)[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    if (/max-age=0/i.test(raw) || /expires=thu, 01[- ]jan[- ]1970/i.test(raw)) {
      jar.delete(name);
      continue;
    }
    jar.set(name, value);
  }
}

function cookieHeader(jar: CookieJar): string | undefined {
  if (jar.size === 0) return undefined;
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function drain(response: Response): Promise<void> {
  try {
    await response.arrayBuffer();
  } catch {
    /* ignore */
  }
}

function makeAgent(allowH2: boolean) {
  return new Agent({
    allowH2,
    connect: {
      lookup(hostname, _options, callback) {
        dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
          if (err) {
            callback(err, [], 4);
            return;
          }
          const list = (Array.isArray(addresses) ? addresses : []).filter((entry) => {
            const ip = typeof entry === "string" ? entry : entry.address;
            return Boolean(ip) && !isBlockedAddress(ip);
          });
          if (list.length === 0) {
            callback(new ExtractError("blocked_address"), [], 4);
            return;
          }
          callback(null, list, 4);
        });
      },
    },
  });
}

const agent = makeAgent(true);
const h1Agent = makeAgent(false);

function looksLikeHtml(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8").decode(bytes.slice(0, 1024)).trimStart().toLowerCase();
  return head.includes("<!doctype html") || head.includes("<html");
}

function mediaType(value: string | null): string {
  return (value ?? "").toLowerCase().split(";")[0]?.trim() ?? "";
}

function isRejectedMediaType(type: string): boolean {
  return (
    type.startsWith("image/") ||
    type.startsWith("video/") ||
    type.startsWith("audio/") ||
    type === "application/pdf" ||
    type === "application/zip" ||
    type === "application/json"
  );
}

function maySniffHtml(type: string): boolean {
  return type === "" || type === "application/octet-stream" || type === "binary/octet-stream";
}

async function readLimitedBody(response: Response): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new ExtractError("too_large");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export function canonicalizeProductUrl(url: URL): URL {
  const amazon = amazonProductUrl(url.href);
  if (amazon && !amazon.searchOnly) {
    try {
      return new URL(amazon.href);
    } catch {
      return url;
    }
  }
  return url;
}

export async function fetchSameOriginJson(
  pageUrl: URL,
  pathname: string,
  signal: AbortSignal,
): Promise<unknown | null> {
  const jsonUrl = new URL(pathname, pageUrl.origin);
  if (jsonUrl.origin !== pageUrl.origin) return null;
  parsePublicHttpUrl(jsonUrl.toString());
  await resolvePublicAddresses(jsonUrl.hostname);
  const response = (await undiciFetch(jsonUrl, {
    method: "GET",
    redirect: "manual",
    headers: {
      "user-agent": BROWSER_UA,
      accept: "application/json",
      referer: pageUrl.href,
    },
    signal,
    dispatcher: agent,
  })) as unknown as Response;
  if (!response.ok) return null;
  const type = mediaType(response.headers.get("content-type"));
  if (type && type !== "application/json" && !type.includes("json")) return null;
  return response.json();
}

async function amazonUsZip(origin: URL, jar: CookieJar, signal: AbortSignal): Promise<void> {
  if (!/^www\.amazon\.com$/i.test(origin.hostname) && !/^amazon\.com$/i.test(origin.hostname)) {
    return;
  }
  const labelUrl = new URL("/gp/glow/get-location-label.html?storeContext=generic&pageType=Detail", origin);
  parsePublicHttpUrl(labelUrl.toString());
  await resolvePublicAddresses(labelUrl.hostname);
  const labelRes = (await undiciFetch(labelUrl, {
    method: "GET",
    redirect: "manual",
    headers: {
      ...requestHeaders(labelUrl, "browser", jar, origin.href),
      accept: "application/json, text/javascript, */*; q=0.01",
      "x-requested-with": "XMLHttpRequest",
    },
    signal,
    dispatcher: agent,
  })) as unknown as Response;
  applySetCookie(jar, labelRes);
  if (!labelRes.ok) {
    await drain(labelRes);
    return;
  }
  let token: string | undefined;
  try {
    const payload = (await labelRes.json()) as { validationToken?: string };
    token = payload.validationToken;
  } catch {
    await drain(labelRes);
    return;
  }
  const changeUrl = new URL("/gp/delivery/ajax/address-change.html", origin);
  parsePublicHttpUrl(changeUrl.toString());
  const body = new URLSearchParams({
    locationType: "LOCATION_INPUT",
    zipCode: "10001",
    storeContext: "generic",
    deviceType: "web",
    pageType: "Detail",
    actionSource: "glow",
  });
  if (token) body.set("validationToken", token);
  const changeRes = (await undiciFetch(changeUrl, {
    method: "POST",
    redirect: "manual",
    headers: {
      ...requestHeaders(changeUrl, "browser", jar, origin.href),
      accept: "application/json, text/javascript, */*; q=0.01",
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "x-requested-with": "XMLHttpRequest",
    },
    body: body.toString(),
    signal,
    dispatcher: agent,
  })) as unknown as Response;
  applySetCookie(jar, changeRes);
  await drain(changeRes);
}

export async function fetchHtml(rawUrl: string): Promise<{ html: string; finalUrl: URL }> {
  let current = canonicalizeProductUrl(parsePublicHttpUrl(rawUrl));
  await assertPublicHostname(current.hostname);

  const amazon = /(^|\.)amazon\./i.test(current.hostname);
  const handEntry = isHandEntryHost(current.hostname);
  const deadline = AbortSignal.timeout(handEntry ? 8_000 : TIMEOUT_MS);
  const profiles: HeaderProfile[] = amazon ? ["plain", "browser"] : ["browser"];
  let profileIndex = 0;
  const jar: CookieJar = new Map();
  let amazonHandshakeDone = false;
  let useH1 = /(^|\.)walmart\.com$/i.test(current.hostname);
  if (amazon && /^(www\.)?amazon\.com$/i.test(current.hostname)) {
    try {
      await amazonUsZip(current, jar, AbortSignal.any([deadline, AbortSignal.timeout(5_000)]));
    } catch {
      /* keep going with the default session */
    }
  }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await resolvePublicAddresses(current.hostname);
    const profile = profiles[profileIndex] ?? "browser";
    const dispatcher = useH1 ? h1Agent : agent;
    let response: Response;
    try {
      response = (await undiciFetch(current, {
        method: "GET",
        redirect: "manual",
        headers: requestHeaders(current, profile, jar),
        signal: deadline,
        dispatcher,
      })) as unknown as Response;
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      const blocked = handEntry ? "blocked_by_site" : "timeout";
      if (deadline.aborted) throw new ExtractError(blocked);
      const message = error instanceof Error ? `${error.message} ${String(error.cause ?? "")}` : "";
      if (/timeout|aborted/i.test(message)) throw new ExtractError(blocked);
      if (!useH1) {
        if (handEntry) throw new ExtractError("blocked_by_site");
        useH1 = true;
        hop -= 1;
        continue;
      }
      if (/ERR_HTTP2_STREAM_ERROR|NGHTTP2_INTERNAL_ERROR|http2/i.test(message)) {
        throw new ExtractError("blocked_by_site");
      }
      throw new ExtractError("fetch_failed");
    }
    applySetCookie(jar, response);

    if (response.status >= 300 && response.status < 400) {
      if (hop === MAX_REDIRECTS) throw new ExtractError("too_many_redirects");
      const location = response.headers.get("location");
      await drain(response);
      if (!location) throw new ExtractError(handEntry ? "blocked_by_site" : "fetch_failed");
      const next = canonicalizeProductUrl(
        parsePublicHttpUrl(new URL(location, current).toString()),
      );
      if (handEntry && (next.pathname === "/" || next.pathname === "")) {
        throw new ExtractError("blocked_by_site");
      }
      current = next;
      await assertPublicHostname(current.hostname);
      continue;
    }

    if (response.status === 403 || response.status === 401 || response.status === 429) {
      await drain(response);
      if (profileIndex < profiles.length - 1) {
        profileIndex += 1;
        hop -= 1;
        continue;
      }
      throw new ExtractError("blocked_by_site");
    }
    const type = mediaType(response.headers.get("content-type"));
    const errorHtml =
      (response.status === 404 || response.status === 410) &&
      (type === "text/html" || type === "application/xhtml+xml" || type === "");
    if (!response.ok) {
      if (errorHtml) {
        let html = "";
        try {
          html = await response.text();
        } catch {
          throw new ExtractError("fetch_failed");
        }
        if (html.length > MAX_BYTES) html = html.slice(0, MAX_BYTES);
        if (isHtmlBotWall(html) || isHandEntryHost(current.hostname)) {
          throw new ExtractError("blocked_by_site");
        }
        throw new ExtractError("no_title");
      }
      await drain(response);
      throw new ExtractError("fetch_failed");
    }
    if (isRejectedMediaType(type)) {
      await drain(response);
      throw new ExtractError("unsupported_type");
    }

    let html: string;
    if (type === "text/html" || type === "application/xhtml+xml") {
      html = await response.text();
      if (html.length > MAX_BYTES) throw new ExtractError("too_large");
    } else {
      const body = await readLimitedBody(response);
      if (!maySniffHtml(type) || !looksLikeHtml(body)) {
        throw new ExtractError("unsupported_type");
      }
      html = new TextDecoder("utf-8").decode(body);
    }

    if (amazon && isAmazonImageCaptcha(html)) {
      throw new ExtractError("blocked_by_site");
    }
    if (amazon && isAmazonContinueWall(html)) {
      if (amazonHandshakeDone) throw new ExtractError("blocked_by_site");
      const continueUrl = amazonContinueUrl(current, html);
      if (!continueUrl) throw new ExtractError("blocked_by_site");
      parsePublicHttpUrl(continueUrl.toString());
      await resolvePublicAddresses(continueUrl.hostname);
      let pass: Response;
      try {
        pass = (await undiciFetch(continueUrl, {
          method: "GET",
          redirect: "manual",
          headers: requestHeaders(continueUrl, profile, jar, current.href),
          signal: deadline,
          dispatcher,
        })) as unknown as Response;
      } catch (error) {
        if (error instanceof ExtractError) throw error;
        if (deadline.aborted) throw new ExtractError("timeout");
        throw new ExtractError("blocked_by_site");
      }
      applySetCookie(jar, pass);
      await drain(pass);
      amazonHandshakeDone = true;
      hop -= 1;
      continue;
    }

    return { html, finalUrl: current };
  }

  throw new ExtractError("too_many_redirects");
}
