import { lookup as dnsLookup } from "node:dns";
import { Agent, type Dispatcher } from "undici";
import { ExtractError } from "@/lib/extract/types";
import {
  assertPublicHostname,
  isBlockedAddress,
  parsePublicHttpUrl,
} from "@/lib/extract/ssrf";

const MAX_BYTES = 2_097_152;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;
const USER_AGENT = "Skupost/1.0 (+https://skupost.vercel.app)";

const agent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      dnsLookup(
        hostname,
        { family: options.family, hints: options.hints, all: true, verbatim: true },
        (err, addresses) => {
          if (err) {
            callback(err, "", 4);
            return;
          }
          const safe = addresses.find((entry) => !isBlockedAddress(entry.address));
          if (!safe) {
            callback(new ExtractError("blocked_address"), "", 4);
            return;
          }
          callback(null, safe.address, safe.family);
        },
      );
    },
  },
});

function contentTypeIsHtml(value: string | null): boolean {
  if (!value) return false;
  return value.toLowerCase().split(";")[0]?.trim() === "text/html";
}

async function readLimitedBody(response: Response): Promise<string> {
  if (!response.body) return "";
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
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

export async function fetchHtml(rawUrl: string): Promise<{ html: string; finalUrl: URL }> {
  let current = parsePublicHttpUrl(rawUrl);
  await assertPublicHostname(current.hostname);

  const deadline = AbortSignal.timeout(TIMEOUT_MS);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    let response: Response;
    try {
      response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: { "user-agent": USER_AGENT, accept: "text/html" },
        signal: deadline,
        dispatcher: agent as Dispatcher,
      } as RequestInit);
    } catch (error) {
      if (error instanceof ExtractError) throw error;
      if (deadline.aborted) throw new ExtractError("timeout");
      throw new ExtractError("fetch_failed");
    }

    if (response.status >= 300 && response.status < 400) {
      if (hop === MAX_REDIRECTS) throw new ExtractError("too_many_redirects");
      const location = response.headers.get("location");
      if (!location) throw new ExtractError("fetch_failed");
      current = parsePublicHttpUrl(new URL(location, current).toString());
      await assertPublicHostname(current.hostname);
      continue;
    }

    if (!response.ok) throw new ExtractError("fetch_failed");
    if (!contentTypeIsHtml(response.headers.get("content-type"))) {
      throw new ExtractError("unsupported_type");
    }

    const html = await readLimitedBody(response);
    return { html, finalUrl: current };
  }

  throw new ExtractError("too_many_redirects");
}
