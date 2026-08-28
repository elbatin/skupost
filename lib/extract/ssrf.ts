import { isIP } from "node:net";
import { promises as dns } from "node:dns";
import { ExtractError } from "@/lib/extract/types";

const ALLOWED_PORTS = new Set([80, 443]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidrV4(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

function mappedV4(ip: string): string | null {
  const lower = ip.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const rest = ip.slice(7);
    if (isIP(rest) === 4) return rest;
  }
  return null;
}

export function isBlockedAddress(ip: string): boolean {
  const v4 = isIP(ip) === 4 ? ip : mappedV4(ip);
  if (v4) {
    return (
      inCidrV4(v4, "127.0.0.0", 8) ||
      inCidrV4(v4, "10.0.0.0", 8) ||
      inCidrV4(v4, "172.16.0.0", 12) ||
      inCidrV4(v4, "192.168.0.0", 16) ||
      inCidrV4(v4, "169.254.0.0", 16) ||
      inCidrV4(v4, "0.0.0.0", 8)
    );
  }
  if (isIP(ip) === 6) {
    const n = ip.toLowerCase();
    if (n === "::1" || n === "::") return true;
    const first = n.split(":")[0] ?? "";
    const prefix = parseInt(first, 16);
    if (!Number.isNaN(prefix) && (prefix & 0xfe00) === 0xfc00) return true;
    return false;
  }
  return true;
}

export function parsePublicHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ExtractError("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ExtractError("invalid_url");
  }
  const port = url.port
    ? Number(url.port)
    : url.protocol === "https:"
      ? 443
      : 80;
  if (!ALLOWED_PORTS.has(port)) {
    throw new ExtractError("blocked_address");
  }
  return url;
}

export async function assertPublicHostname(hostname: string): Promise<void> {
  if (isIP(hostname)) {
    if (isBlockedAddress(hostname)) throw new ExtractError("blocked_address");
    return;
  }
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (records.length === 0) throw new ExtractError("blocked_address");
    for (const record of records) {
      if (isBlockedAddress(record.address)) {
        throw new ExtractError("blocked_address");
      }
    }
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("blocked_address");
  }
}
