import { generatePosts } from "@/lib/ai/generate";
import { allowGenerate, clientIp, generateLimitConfigured } from "@/lib/ai/rate-limit";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { persistGenerationIfSignedIn } from "@/lib/supabase/persist-generation";
import { persistAnonymousGeneration } from "@/lib/supabase/persist-anonymous-generation";
import { hashClientIp, ipHasDemoInWindow, recordAnonDemo } from "@/lib/supabase/anon-demos";
import { assertCanGenerate, bumpFreeGeneration } from "@/lib/billing/entitlement";
import {
  GENERATE_MESSAGES,
  GENERATE_STATUS,
  GenerateError,
  LIMIT_MESSAGES,
  type BrandTone,
  type GenerateErrorCode,
} from "@/lib/ai/types";
import { LIMIT_UPGRADE } from "@/lib/billing/limits";
import type { ProductDraft } from "@/lib/extract/types";
import { captureRouteError } from "@/lib/sentry";

export const maxDuration = 120;

const TONES: BrandTone[] = ["direct", "playful", "premium"];

function jsonError(code: GenerateErrorCode, cause?: unknown) {
  const status = GENERATE_STATUS[code];
  if (status >= 500) {
    captureRouteError(code, { status }, cause);
  }
  return Response.json(
    { error: { code, message: GENERATE_MESSAGES[code] } },
    { status },
  );
}

function asProduct(value: unknown): ProductDraft | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.title !== "string") return null;
  const text = (key: string) =>
    typeof row[key] === "string" ? (row[key] as string) : null;
  return {
    title: row.title,
    description: text("description"),
    price: text("price"),
    currency: text("currency"),
    image_url: text("image_url"),
    brand: text("brand"),
  };
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  if (!generateLimitConfigured()) return jsonError("not_configured");
  const ip = clientIp(request);
  const allowed = await allowGenerate(ip);
  if (!allowed) return jsonError("rate_limited");

  const entitlement = await assertCanGenerate();
  if (!entitlement.ok) {
    return Response.json(
      {
        error: {
          code: "limit_reached",
          message: LIMIT_MESSAGES[entitlement.kind],
          kind: entitlement.kind,
          upgrade: LIMIT_UPGRADE[entitlement.kind],
        },
      },
      { status: 403 },
    );
  }

  const ipHash = hashClientIp(ip);
  if (!entitlement.userId) {
    const used = await ipHasDemoInWindow(ipHash);
    if (used === null) return jsonError("demo_unavailable");
    if (used) return jsonError("demo_limit");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("missing_name");
  }
  const payload = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const product = asProduct(payload.product);
  if (!product || !product.title.trim()) return jsonError("missing_name");
  const tone = payload.tone;
  if (typeof tone !== "string" || !TONES.includes(tone as BrandTone)) {
    return jsonError("invalid_tone");
  }

  try {
    const resolvedTone = tone as BrandTone;
    const posts = await generatePosts(product, resolvedTone);
    const generationId = entitlement.userId
      ? await persistGenerationIfSignedIn({
          product,
          tone: resolvedTone,
          posts,
          model: "sonnet-4-6",
        })
      : await persistAnonymousGeneration({
          product,
          tone: resolvedTone,
          posts,
          model: "sonnet-4-6",
        });
    if (!entitlement.userId && generationId) {
      await recordAnonDemo({ ipHash, generationId });
    }
    if (entitlement.userId && entitlement.plan === "free" && generationId) {
      await bumpFreeGeneration(entitlement.userId);
    }
    return Response.json({ posts, generationId });
  } catch (error) {
    if (error instanceof GenerateError) return jsonError(error.code, error);
    return jsonError("provider_error", error);
  }
}
