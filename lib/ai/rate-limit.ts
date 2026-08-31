import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { aiEnv } from "@/lib/ai/env";

export function generateLimitConfigured(): boolean {
  return Boolean(aiEnv.upstashRedisRestUrl && aiEnv.upstashRedisRestToken);
}

function limiter(): Ratelimit {
  const redis = new Redis({
    url: aiEnv.upstashRedisRestUrl!,
    token: aiEnv.upstashRedisRestToken!,
  });
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "1 h"),
    prefix: "skupost:generate",
  });
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function allowGenerate(ip: string): Promise<boolean> {
  const result = await limiter().limit(ip);
  return result.success;
}
