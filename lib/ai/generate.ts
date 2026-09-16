import { checkContentSafety, safetyRetryNote } from "@/lib/ai/content-safety";
import { complete } from "@/lib/ai/provider";
import { STAGE_A_SYSTEM, stageAUser, stageBSystem, stageBUser } from "@/lib/ai/prompts";
import { generationOutputSchema, stageASchema, type GenerationOutput, type StageAResult } from "@/lib/ai/schema";
import { GenerateError, ProviderError, type BrandTone } from "@/lib/ai/types";
import type { ProductDraft } from "@/lib/extract/types";

const RUN_TIMEOUT_MS = 150_000;
const STAGE_A_MAX = 600;
const STAGE_B_MAX = 4500;
const STAGE_A_ATTEMPT_MS = 20_000;
const STAGE_B_ATTEMPT_MS = 55_000;

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  const attempts = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) attempts.push(fenced[1].trim());
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) attempts.push(trimmed.slice(start, end + 1));
  let last: unknown;
  for (const candidate of attempts) {
    try {
      return JSON.parse(candidate);
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new SyntaxError("not json");
}

async function completeStage<T>(
  stage: "A" | "B",
  system: string,
  user: string,
  maxOutputTokens: number,
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
  maxAttempts = 2,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const result = await complete({
      system,
      user,
      maxOutputTokens,
      attemptTimeoutMs: stage === "A" ? STAGE_A_ATTEMPT_MS : STAGE_B_ATTEMPT_MS,
    });
    try {
      const parsed = parseJson(result.text);
      const checked = schema.safeParse(parsed);
      if (checked.success) return checked.data;
      lastError = new GenerateError("invalid_output");
    } catch (error) {
      lastError = error instanceof GenerateError ? error : new GenerateError("invalid_output");
    }
  }
  if (lastError instanceof GenerateError) throw lastError;
  throw new GenerateError("invalid_output");
}

export async function generatePosts(
  product: ProductDraft,
  tone: BrandTone,
): Promise<GenerationOutput> {
  const work = (async () => {
    const stageA = await completeStage<StageAResult>(
      "A",
      STAGE_A_SYSTEM,
      stageAUser(product),
      STAGE_A_MAX,
      stageASchema,
    );
    const inputText = [product.title, product.description, product.brand, product.price, product.currency]
      .filter(Boolean)
      .join(" ");
    const posts = await completeStage<GenerationOutput>(
      "B",
      stageBSystem(tone),
      stageBUser(product, stageA),
      STAGE_B_MAX,
      generationOutputSchema,
    );
    const firstHits = checkContentSafety(posts, inputText);
    if (firstHits.length === 0) return posts;
    const retried = await completeStage<GenerationOutput>(
      "B",
      stageBSystem(tone),
      stageBUser(product, stageA, safetyRetryNote(firstHits)),
      STAGE_B_MAX,
      generationOutputSchema,
      1,
    );
    if (checkContentSafety(retried, inputText).length > 0) {
      throw new GenerateError("invalid_output");
    }
    return retried;
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ProviderError("timeout")), RUN_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
