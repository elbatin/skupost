import { isIP } from "node:net";
import { promises as dns } from "node:dns";
import { ExtractError } from "@/lib/extract/types";

const ALLOWED_PORTS = new Set([80, 443]);

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.google",
  "metadata",
  "instance-data",
  "kubernetes.default",
  "kubernetes.default.svc",
  "kubernetes.default.svc.cluster.local",
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidrV4(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

function expandIpv6(ip: string): number[] | null {
  const lower = ip.toLowerCase();
  if (lower.includes(".")) return null;
  const [head, tail] = lower.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  if (lower.includes("::")) {
    const missing = 8 - headParts.filter(Boolean).length - tailParts.filter(Boolean).length;
    if (missing < 0) return null;
    const parts = [
      ...headParts.filter(Boolean),
      ...Array.from({ length: missing }, () => "0"),
      ...tailParts.filter(Boolean),
    ];
    if (parts.length !== 8) return null;
    return parts.map((p) => parseInt(p, 16));
  }
  const parts = lower.split(":");
  if (parts.length !== 8) return null;
  return parts.map((p) => parseInt(p, 16));
}

function mappedV4(ip: string): string | null {
  const lower = ip.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const rest = ip.slice(7);
    if (isIP(rest) === 4) return rest;
  }
  const groups = expandIpv6(ip);
  if (!groups) return null;
  const prefixZero = groups.slice(0, 5).every((g) => g === 0);
  if (prefixZero && groups[5] === 0xffff) {
    const hi = groups[6]!;
    const lo = groups[7]!;
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

function isBlockedV6(ip: string): boolean {
  const groups = expandIpv6(ip);
  if (!groups) return true;
  const n = ip.toLowerCase();
  if (n === "::1" || n === "::") return true;
  if (groups.every((g, i) => (i === 7 ? g === 1 : g === 0))) return true;
  if (groups.every((g) => g === 0)) return true;

  const first = groups[0]!;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xfe00) === 0xfc00) return true;
  if (first === 0xff00 || (first & 0xff00) === 0xff00) return true;
  if (first === 0x2001 && groups[1] === 0xdb8) return true;
  return false;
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
      inCidrV4(v4, "0.0.0.0", 8) ||
      inCidrV4(v4, "100.64.0.0", 10) ||
      inCidrV4(v4, "192.0.0.0", 24) ||
      inCidrV4(v4, "192.0.2.0", 24) ||
      inCidrV4(v4, "198.51.100.0", 24) ||
      inCidrV4(v4, "203.0.113.0", 24) ||
      inCidrV4(v4, "198.18.0.0", 15) ||
      inCidrV4(v4, "224.0.0.0", 4) ||
      inCidrV4(v4, "240.0.0.0", 4)
    );
  }
  if (isIP(ip) === 6) return isBlockedV6(ip);
  return true;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  if (host === "169.254.169.254" || host.startsWith("169.254.")) return true;
  return false;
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
  if (url.username || url.password) {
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
  if (isBlockedHostname(url.hostname)) {
    throw new ExtractError("blocked_address");
  }
  return url;
}

export async function resolvePublicAddresses(hostname: string): Promise<string[]> {
  if (isIP(hostname)) {
    if (isBlockedAddress(hostname)) throw new ExtractError("blocked_address");
    return [hostname];
  }
  if (isBlockedHostname(hostname)) throw new ExtractError("blocked_address");
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    const publicIps = records
      .map((record) => record.address)
      .filter((address) => address && !isBlockedAddress(address));
    if (publicIps.length === 0) throw new ExtractError("blocked_address");
    return publicIps;
  } catch (error) {
    if (error instanceof ExtractError) throw error;
    throw new ExtractError("blocked_address");
  }
}

export async function assertPublicHostname(hostname: string): Promise<void> {
  await resolvePublicAddresses(hostname);
}
