import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { aiEnv } from "@/lib/ai/env";

export function generateLimitConfigured(): boolean {
  return Boolean(aiEnv.upstashRedisRestUrl && aiEnv.upstashRedisRestToken);
}

function redis(): Redis {
  return new Redis({
    url: aiEnv.upstashRedisRestUrl!,
    token: aiEnv.upstashRedisRestToken!,
  });
}

function generateLimiter(): Ratelimit {
  return new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(5, "1 h"),
    prefix: "skupost:generate",
  });
}

function extractLimiter(): Ratelimit {
  return new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(40, "1 h"),
    prefix: "skupost:extract",
  });
}

function firstForwardedHop(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

export function clientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");
  const fromVercel = firstForwardedHop(vercelForwarded);
  if (fromVercel) return fromVercel;
  const forwarded = firstForwardedHop(request.headers.get("x-forwarded-for"));
  if (forwarded) return forwarded;
  return "unknown";
}

export async function allowGenerate(ip: string): Promise<boolean> {
  const result = await generateLimiter().limit(ip);
  return result.success;
}

export async function allowExtract(ip: string): Promise<boolean> {
  const result = await extractLimiter().limit(ip);
  return result.success;
}
