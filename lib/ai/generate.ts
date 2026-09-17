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

function repeatedFullTitle(posts: GenerationOutput, title: string): boolean {
  const needle = title.replace(/\s+/g, " ").trim().toLowerCase();
  if (needle.length < 12) return false;
  return posts.reels.filter((reel) => reel.hook.toLowerCase().includes(needle)).length >= 3;
}

function telegramDirectHooks(posts: GenerationOutput, tone: BrandTone): boolean {
  if (tone !== "direct") return false;
  return posts.reels.some((reel) => {
    const hook = reel.hook.replace(/\s+/g, " ").trim();
    if (
      hook.length < 110 &&
      /\.\s*\d+(?:\.\d+)?\s*(USD|TRY|GBP|EUR|CAD|AUD)?\.?$/i.test(hook)
    ) {
      return true;
    }
    const bits = hook.split(/[.!?]/).map((part) => part.trim()).filter(Boolean);
    return (
      bits.length >= 2 &&
      bits.every((part) => part.split(/\s+/).length <= 6) &&
      hook.length < 90
    );
  });
}

function formulaicDirectAsks(posts: GenerationOutput, tone: BrandTone): boolean {
  if (tone !== "direct") return false;
  const ask =
    /\bso (grab it|pick one up|order if|buy it if)\b|\b(do you want one|should you pick it up|are you ready to buy)\b/i;
  const asked = posts.reels.filter((reel) => ask.test(reel.hook)).length;
  const questions = posts.reels.filter((reel) => /\?\s*$/.test(reel.hook.trim())).length;
  return asked >= 2 || questions >= 3;
}

function missingPlayfulAside(posts: GenerationOutput, tone: BrandTone): boolean {
  if (tone !== "playful") return false;
  const wry =
    /\b(honestly|anyway|look,|sure,|clock out|moonlighting|having a moment|not that|yes, the)\b/i;
  const hookHit = posts.reels.some((reel) => wry.test(reel.hook));
  const captionHit = posts.captions.some((caption) => wry.test(caption.text));
  return !hookHit || !captionHit;
}

const TITLE_DUMP_RETRY =
  "The last draft pasted the full product title into every Reel hook. Write three different hooks that lead with a listing fact. Use a short name at most once. Captions may use the full name and price.";

const TELEGRAM_RETRY =
  "The last Direct draft used telegram fragments (short noun phrases and a bare price). Write spoken sentences a person would say on camera. Put the price in captions and ads, not as the whole Reel hook.";

const FORMULA_RETRY =
  "The last Direct draft reused the same ask across Reel hooks ('so grab it', 'do you want one?', 'are you ready to buy?'). Write three different spoken statements. Lead with a listing fact. Put the ask in the CTA, not as a matching question on every hook.";

const PLAYFUL_RETRY =
  "The last Playful draft was a spec dump. Put one wry human aside in a Reel hook and again in the Instagram caption. Keep the listing facts. No emoji.";

function stripVoiceLabel(text: string): string {
  const next = text.replace(/^(direct|playful|premium)\s*[:\-–—]\s*/i, "").trim();
  return next || text;
}

function stripVoiceLabels(posts: GenerationOutput): GenerationOutput {
  return {
    ...posts,
    product_summary: {
      ...posts.product_summary,
      one_liner: stripVoiceLabel(posts.product_summary.one_liner),
    },
    reels: posts.reels.map((reel) => ({
      ...reel,
      hook: stripVoiceLabel(reel.hook),
      script: stripVoiceLabel(reel.script),
      cta: stripVoiceLabel(reel.cta),
    })),
    carousel: {
      ...posts.carousel,
      caption: stripVoiceLabel(posts.carousel.caption),
      slides: posts.carousel.slides.map((slide) => ({
        ...slide,
        headline: stripVoiceLabel(slide.headline),
        body: stripVoiceLabel(slide.body),
      })),
    },
    stories: posts.stories.map((story) => ({
      ...story,
      text: stripVoiceLabel(story.text),
    })),
    captions: posts.captions.map((caption) => ({
      ...caption,
      text: stripVoiceLabel(caption.text),
    })),
    ad_copy: posts.ad_copy.map((ad) => ({
      ...ad,
      headline: stripVoiceLabel(ad.headline),
      primary_text: stripVoiceLabel(ad.primary_text),
    })),
  };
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
    let posts = await completeStage<GenerationOutput>(
      "B",
      stageBSystem(tone),
      stageBUser(product, stageA),
      STAGE_B_MAX,
      generationOutputSchema,
    );
    const retryNotes = [
      repeatedFullTitle(posts, product.title) ? TITLE_DUMP_RETRY : "",
      telegramDirectHooks(posts, tone) ? TELEGRAM_RETRY : "",
      formulaicDirectAsks(posts, tone) ? FORMULA_RETRY : "",
      missingPlayfulAside(posts, tone) ? PLAYFUL_RETRY : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (retryNotes) {
      posts = await completeStage<GenerationOutput>(
        "B",
        stageBSystem(tone),
        stageBUser(product, stageA, retryNotes),
        STAGE_B_MAX,
        generationOutputSchema,
        1,
      );
    }
    posts = stripVoiceLabels(posts);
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
    return stripVoiceLabels(retried);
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
