import { generatePosts } from "@/lib/ai/generate";

export const maxDuration = 60;
import {
  GENERATE_MESSAGES,
  GENERATE_STATUS,
  GenerateError,
  type BrandTone,
  type GenerateErrorCode,
} from "@/lib/ai/types";
import type { ProductDraft } from "@/lib/extract/types";

const TONES: BrandTone[] = ["direct", "playful", "premium"];

function jsonError(code: GenerateErrorCode) {
  return Response.json(
    { error: { code, message: GENERATE_MESSAGES[code] } },
    { status: GENERATE_STATUS[code] },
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
  if (tone !== undefined && (typeof tone !== "string" || !TONES.includes(tone as BrandTone))) {
    return jsonError("invalid_tone");
  }

  try {
    const posts = await generatePosts(product, (tone as BrandTone) || "direct");
    return Response.json({ posts });
  } catch (error) {
    if (error instanceof GenerateError) return jsonError(error.code);
    return jsonError("provider_error");
  }
}
