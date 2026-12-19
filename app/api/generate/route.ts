import { cookies } from "next/headers";
import { generatePosts, type GenerateProgress } from "@/lib/ai/generate";
import { allowGenerate, clientIp, generateLimitConfigured } from "@/lib/ai/rate-limit";
import { ACQUISITION_COOKIE, parseTouch } from "@/lib/attribution/touch";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { persistGenerationIfSignedIn } from "@/lib/supabase/persist-generation";
import { persistAnonymousGeneration } from "@/lib/supabase/persist-anonymous-generation";
import { hashClientIp, recordAnonDemo } from "@/lib/supabase/anon-demos";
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

export const maxDuration = 300;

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

  const stream = payload.stream === true;

  try {
    const resolvedTone = tone as BrandTone;
    if (stream) {
      const encoder = new TextEncoder();
      const body = new ReadableStream({
        async start(controller) {
          const send = (event: GenerateProgress | { kind: "saved"; posts: unknown; generationId: string | null; provider: string; model: string } | { kind: "error"; code: string; message: string }) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          };
          try {
            const generated = await generatePosts(product, resolvedTone, (event) => send(event));
            const posts = generated.posts;
            const generationId = entitlement.userId
              ? await persistGenerationIfSignedIn({
                  product,
                  tone: resolvedTone,
                  posts,
                  model: generated.model,
                  provider: generated.provider,
                })
              : await persistAnonymousGeneration({
                  product,
                  tone: resolvedTone,
                  posts,
                  model: generated.model,
                  provider: generated.provider,
                });
            if (!entitlement.userId && generationId) {
              const jar = await cookies();
              const touch = parseTouch(jar.get(ACQUISITION_COOKIE)?.value);
              await recordAnonDemo({
                ipHash,
                generationId,
                utmSource: touch ? touch.source : null,
                utmCampaign: touch ? touch.campaign : null,
              });
            }
            if (entitlement.userId && entitlement.plan === "free" && generationId) {
              await bumpFreeGeneration(entitlement.userId);
            }
            send({
              kind: "saved",
              posts,
              generationId,
              provider: generated.provider,
              model: generated.model,
            });
          } catch (error) {
            const code = error instanceof GenerateError ? error.code : "provider_error";
            send({ kind: "error", code, message: GENERATE_MESSAGES[code] ?? GENERATE_MESSAGES.provider_error });
          } finally {
            controller.close();
          }
        },
      });
      return new Response(body, {
        headers: {
          "content-type": "application/x-ndjson; charset=utf-8",
          "cache-control": "no-store",
          "x-accel-buffering": "no",
        },
      });
    }
    const generated = await generatePosts(product, resolvedTone);
    const posts = generated.posts;
    const generationId = entitlement.userId
      ? await persistGenerationIfSignedIn({
          product,
          tone: resolvedTone,
          posts,
          model: generated.model,
          provider: generated.provider,
        })
      : await persistAnonymousGeneration({
          product,
          tone: resolvedTone,
          posts,
          model: generated.model,
          provider: generated.provider,
        });
    if (!entitlement.userId && generationId) {
      const jar = await cookies();
      const touch = parseTouch(jar.get(ACQUISITION_COOKIE)?.value);
      await recordAnonDemo({
        ipHash,
        generationId,
        utmSource: touch ? touch.source : null,
        utmCampaign: touch ? touch.campaign : null,
      });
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
