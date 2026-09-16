import { lookup as dnsLookup } from "node:dns";
import { Agent, fetch as undiciFetch } from "undici";
import { ExtractError } from "./types";
import {
  assertPublicHostname,
  isBlockedAddress,
  parsePublicHttpUrl,
  resolvePublicAddresses,
} from "./ssrf";

const MAX_BYTES = 4_194_304;
const TIMEOUT_MS = 18_000;
const MAX_REDIRECTS = 5;
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
type HeaderProfile = "browser" | "plain";

function requestHeaders(url: URL, profile: HeaderProfile): Record<string, string> {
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
  if (profile === "browser") {
    headers["upgrade-insecure-requests"] = "1";
    if (/(^|\.)amazon\./i.test(url.hostname)) {
      headers.referer = `${url.origin}/`;
    }
  }
  return headers;
}

const agent = new Agent({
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
  const host = url.hostname.toLowerCase();
  if (/(^|\.)amazon\./.test(host)) {
    const dp = url.pathname.match(
      /(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/product\/|\/asin\/)([A-Z0-9]{10})/i,
    );
    const asinQuery = url.searchParams.get("asin") ?? url.searchParams.get("ASIN");
    const asin = dp?.[1] ?? (asinQuery && /^[A-Z0-9]{10}$/i.test(asinQuery) ? asinQuery : null);
    if (asin) {
      const next = new URL(url.origin);
      next.pathname = `/dp/${asin.toUpperCase()}`;
      return next;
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
    },
    signal,
    dispatcher: agent,
  })) as unknown as Response;
  if (!response.ok) return null;
  const type = mediaType(response.headers.get("content-type"));
  if (type && type !== "application/json" && !type.includes("json")) return null;
  return response.json();
}

export async function fetchHtml(rawUrl: string): Promise<{ html: string; finalUrl: URL }> {
  let current = canonicalizeProductUrl(parsePublicHttpUrl(rawUrl));
  await assertPublicHostname(current.hostname);

  const deadline = AbortSignal.timeout(TIMEOUT_MS);
  const amazon = /(^|\.)amazon\./i.test(current.hostname);
  const profiles: HeaderProfile[] = amazon ? ["plain", "browser"] : ["browser"];
  let profileIndex = 0;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await resolvePublicAddresses(current.hostname);
    let response: Response;
    try {
      response = (await undiciFetch(current, {
        method: "GET",
        redirect: "manual",
        headers: requestHeaders(current, profiles[profileIndex] ?? "browser"),
        signal: deadline,
        dispatcher: agent,
      })) as unknown as Response;
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      if (deadline.aborted) throw new ExtractError("timeout");
      const message = error instanceof Error ? `${error.message} ${String(error.cause ?? "")}` : "";
      if (/timeout|aborted/i.test(message)) throw new ExtractError("timeout");
      throw new ExtractError("fetch_failed");
    }

    if (response.status >= 300 && response.status < 400) {
      if (hop === MAX_REDIRECTS) throw new ExtractError("too_many_redirects");
      const location = response.headers.get("location");
      if (!location) throw new ExtractError("fetch_failed");
      current = canonicalizeProductUrl(
        parsePublicHttpUrl(new URL(location, current).toString()),
      );
      await assertPublicHostname(current.hostname);
      continue;
    }

    if (response.status === 403 || response.status === 401 || response.status === 429) {
      if (profileIndex < profiles.length - 1) {
        profileIndex += 1;
        hop -= 1;
        continue;
      }
      throw new ExtractError("blocked_by_site");
    }
    if (!response.ok) throw new ExtractError("fetch_failed");

    const type = mediaType(response.headers.get("content-type"));
    if (isRejectedMediaType(type)) {
      throw new ExtractError("unsupported_type");
    }

    if (type === "text/html" || type === "application/xhtml+xml") {
      const html = await response.text();
      if (html.length > MAX_BYTES) throw new ExtractError("too_large");
      return { html, finalUrl: current };
    }
    const body = await readLimitedBody(response);
    if (maySniffHtml(type) && looksLikeHtml(body)) {
      return { html: new TextDecoder("utf-8").decode(body), finalUrl: current };
    }
    throw new ExtractError("unsupported_type");
  }

  throw new ExtractError("too_many_redirects");
}
