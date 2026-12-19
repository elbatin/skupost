import { checkContentSafety, safetyRetryNote } from "@/lib/ai/content-safety";
import { listingParrot, salvageListingParrot } from "@/lib/ai/listing-parrot";
import { complete } from "@/lib/ai/provider";
import { STAGE_A_SYSTEM, stageAUser, stageBSliceSystem, stageBUser } from "@/lib/ai/prompts";
import {
  adsSliceSchema,
  captionsSliceSchema,
  carouselSliceSchema,
  productSummarySchema,
  reelsSliceSchema,
  STAGE_B_SLICES,
  stageASchema,
  storiesSliceSchema,
  type GenerationOutput,
  type PartialGeneration,
  type ProductSummary,
  type StageAResult,
  type StageBSlice,
} from "@/lib/ai/schema";
import { GenerateError, ProviderError, type BrandTone } from "@/lib/ai/types";
import type { ProductDraft } from "@/lib/extract/types";

const RUN_TIMEOUT_MS = 270_000;
const STAGE_A_MAX = 600;
const STAGE_B_MAX: Record<StageBSlice, number> = {
  reels: 1400,
  stories: 900,
  carousel: 1200,
  captions: 900,
  ads: 700,
};
const STAGE_A_ATTEMPT_MS = 30_000;
const STAGE_B_ATTEMPT_MS = 45_000;
const STAGE_B_DESCRIPTION_MAX = 500;

const SLICE_SCHEMA = {
  reels: reelsSliceSchema,
  stories: storiesSliceSchema,
  carousel: carouselSliceSchema,
  captions: captionsSliceSchema,
  ads: adsSliceSchema,
} as const;

function clipDescription(value: string | null | undefined, max = STAGE_B_DESCRIPTION_MAX): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return trimmed.slice(0, max).trimEnd();
}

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
): Promise<{ data: T; provider: string; model: string }> {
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
      if (checked.success) {
        return { data: checked.data, provider: result.provider, model: result.model };
      }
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
  if (tone !== "direct" && tone !== "playful") return false;
  return posts.reels.some((reel) => {
    const hook = reel.hook.replace(/\s+/g, " ").trim();
    if (/\b(is listed at|sits at|the listing puts)\b/i.test(hook)) return true;
    if (/^(max load|sold separately|measures)\b/i.test(hook)) return true;
    if (/\bsold separately\.?$/i.test(hook) && hook.split(/\s+/).length <= 8) return true;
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

function metaListingHooks(posts: GenerationOutput): boolean {
  return posts.reels.some((reel) =>
    /\b(named on the page|named on this page|listed use|does what the listing names|on the listing)\b/i.test(reel.hook),
  );
}

function brandMakesTitleHooks(posts: GenerationOutput, product: ProductDraft): boolean {
  const brand = product.brand?.trim();
  if (!brand) return false;
  const needle = new RegExp(
    `${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+makes this\\b`,
    "i",
  );
  return posts.reels.some((reel) => needle.test(reel.hook));
}

function formulaicDirectAsks(posts: GenerationOutput, tone: BrandTone): boolean {
  if (tone !== "direct") return false;
  const ask =
    /\bso (grab it|pick one up|order if|buy it if)\b|\b(do you want one|should you pick it up|are you ready to buy)\b/i;
  const asked = posts.reels.filter((reel) => ask.test(reel.hook)).length;
  const questions = posts.reels.filter((reel) => /\?\s*$/.test(reel.hook.trim())).length;
  return asked >= 2 || questions >= 3;
}

function missingListedPrice(posts: GenerationOutput, product: ProductDraft): boolean {
  const price = product.price?.trim();
  if (!price) return false;
  const hay = [
    ...posts.captions.map((caption) => caption.text),
    ...posts.ad_copy.map((ad) => `${ad.primary_text} ${ad.headline}`),
  ]
    .join(" ")
    .replace(/,/g, "");
  const compact = price.replace(/,/g, "");
  const variants = [compact, compact.replace(/\.00$/, "")].filter(Boolean);
  return !variants.some((value) =>
    new RegExp(`(?<!\\d)${value.replace(/\./g, "\\.")}(?!\\d)`).test(hay),
  );
}

function missingPlayfulAside(posts: GenerationOutput, tone: BrandTone): boolean {
  if (tone !== "playful") return false;
  const wry =
    /\b(honestly|anyway|look,|sure,|clock out|moonlighting|having a moment|not that|yes, the|jealous|squatter|owns the corner|filed for)\b/i;
  const hookHit = posts.reels.some((reel) => wry.test(reel.hook));
  const captionHit = posts.captions.some((caption) => wry.test(caption.text));
  return !hookHit || !captionHit;
}

const TITLE_DUMP_RETRY =
  "The last draft pasted the full product title into every Reel hook. Write three different hooks that lead with a listing fact. Use a short name at most once. Captions may use the full name and price.";

const TELEGRAM_RETRY =
  "The last Direct draft used telegram fragments (short noun phrases, a bare price, or 'Name is listed at 100 USD'). Write spoken sentences a person would say on camera. Lead with a listing fact (material, size, use). Put the price in captions and ads, not as the whole Reel hook.";

const FORMULA_RETRY =
  "The last Direct draft reused the same ask across Reel hooks ('so grab it', 'do you want one?', 'are you ready to buy?'). Write three different spoken statements. Lead with a listing fact. Put the ask in the CTA, not as a matching question on every hook.";

const PLAYFUL_RETRY =
  "The last Playful draft was a spec dump. Put one wry human aside in a Reel hook and again in the Instagram caption. Keep the listing facts. No emoji.";

const PRICE_RETRY =
  "The last draft omitted the listed price from captions and ads. Use the exact listing price (and currency if given) at least once in captions and at least once in ad_copy. Do not invent a different amount.";

const PARROT_RETRY =
  "The last draft reprinted listing sentences in Reel hooks, captions, or ads. Translate one fact per line into a spoken camera line. Keep sizes, names, and the listed price. Do not paste catalog clauses or stack every listing bullet into a caption or ad (no 'plays music, audiobooks, and podcasts from Amazon Music, Apple Music, Spotify...').";

const DETACHED_RETRY =
  "The last draft used a generic lifestyle hook that does not name a listing fact (size, material, use, brand, or product). Lead every Reel hook with a fact from this listing. Do not open on a mood line like 'Need a few extra minutes in the morning.'";

const BRAND_MAKES_RETRY =
  "The last draft used 'Brand makes this Product' as a Reel hook. Lead with a listing fact (material, size, use, feel) instead of restating who makes the named product.";

const META_RETRY =
  "The last draft used a meta hook ('named on the page', 'listed use', 'does what the listing names'). Lead with a concrete listing fact instead.";

function genericDetachedHooks(posts: GenerationOutput, product: ProductDraft): boolean {
  const identity = new Set(
    `${product.title ?? ""} ${product.brand ?? ""}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3),
  );
  if (identity.size === 0) return false;
  return posts.reels.some((reel) => {
    const words = reel.hook
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3);
    return !words.some((word) => identity.has(word));
  });
}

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

type SliceData = {
  reels: GenerationOutput["reels"];
  stories: GenerationOutput["stories"];
  carousel: GenerationOutput["carousel"];
  captions: GenerationOutput["captions"];
  ads: GenerationOutput["ad_copy"];
};

export type GenerateProgress =
  | { kind: "summary"; summary: ProductSummary; elapsedMs: number }
  | { kind: "slice"; slice: StageBSlice; posts: PartialGeneration; elapsedMs: number }
  | { kind: "done"; posts: GenerationOutput; provider: string; model: string; elapsedMs: number };

function snapshot(summary: ProductSummary, slices: Partial<SliceData>): PartialGeneration {
  return {
    product_summary: summary,
    reels: slices.reels ?? [],
    stories: slices.stories ?? [],
    carousel: slices.carousel ?? null,
    captions: slices.captions ?? [],
    ad_copy: slices.ads ?? [],
  };
}

function summaryFromStageA(stageA: StageAResult): ProductSummary {
  const parsed = productSummarySchema.safeParse({
    one_liner: stageA.angles[0],
    audience: stageA.audience,
    key_benefits: stageA.angles,
  });
  if (!parsed.success) throw new GenerateError("invalid_output");
  return parsed.data;
}

function assemble(summary: ProductSummary, slices: Partial<SliceData>): GenerationOutput | null {
  if (!slices.reels || !slices.stories || !slices.carousel || !slices.captions || !slices.ads) {
    return null;
  }
  return {
    product_summary: summary,
    reels: slices.reels,
    stories: slices.stories,
    carousel: slices.carousel,
    captions: slices.captions,
    ad_copy: slices.ads,
  };
}

async function writeSlice(
  slice: StageBSlice,
  product: ProductDraft,
  tone: BrandTone,
  stageA: StageAResult,
  extra?: string,
  maxAttempts = 2,
): Promise<{ data: unknown; provider: string; model: string }> {
  const hit = await completeStage<Record<string, unknown>>(
    "B",
    stageBSliceSystem(tone, slice),
    stageBUser(product, stageA, extra),
    STAGE_B_MAX[slice],
    SLICE_SCHEMA[slice] as { safeParse: (value: unknown) => { success: true; data: Record<string, unknown> } | { success: false } },
    maxAttempts,
  );
  const key = slice === "ads" ? "ad_copy" : slice;
  return { data: hit.data[key], provider: hit.provider, model: hit.model };
}

export async function generatePosts(
  product: ProductDraft,
  tone: BrandTone,
  onProgress?: (event: GenerateProgress) => void,
): Promise<{ posts: GenerationOutput; provider: string; model: string }> {
  const started = Date.now();
  let provider = "";
  let model = "";
  const work = (async () => {
    const stageAHit = await completeStage<StageAResult>(
      "A",
      STAGE_A_SYSTEM,
      stageAUser(product),
      STAGE_A_MAX,
      stageASchema,
    );
    const stageA = stageAHit.data;
    const summary = summaryFromStageA(stageA);
    onProgress?.({ kind: "summary", summary, elapsedMs: Date.now() - started });
    const stageBProduct: ProductDraft = {
      ...product,
      description: clipDescription(product.description),
    };
    const inputText = [product.title, product.description, product.brand, product.price, product.currency]
      .filter(Boolean)
      .join(" ");
    const slices: Partial<SliceData> = {};
    const remember = (hit: { provider: string; model: string }) => {
      provider = hit.provider;
      model = hit.model;
    };
    const emit = (slice: StageBSlice, hit: { provider: string; model: string }) => {
      remember(hit);
      onProgress?.({
        kind: "slice",
        slice,
        posts: snapshot(summary, slices),
        elapsedMs: Date.now() - started,
      });
    };

    const SLICE_CONCURRENCY = 3;
    const queue = [...STAGE_B_SLICES];
    const sliceStarted = Date.now();
    const runOne = async (slice: StageBSlice) => {
      const sliceAt = Date.now();
      const hit = await writeSlice(slice, stageBProduct, tone, stageA);
      console.log(JSON.stringify({ stage: "B", slice, ms: Date.now() - sliceAt }));
      if (slice === "reels") slices.reels = hit.data as SliceData["reels"];
      else if (slice === "stories") slices.stories = hit.data as SliceData["stories"];
      else if (slice === "carousel") slices.carousel = hit.data as SliceData["carousel"];
      else if (slice === "captions") slices.captions = hit.data as SliceData["captions"];
      else slices.ads = hit.data as SliceData["ads"];
      emit(slice, hit);
    };
    await Promise.all(
      Array.from({ length: Math.min(SLICE_CONCURRENCY, queue.length) }, async () => {
        for (let slice = queue.shift(); slice; slice = queue.shift()) {
          await runOne(slice);
        }
      }),
    );
    console.log(JSON.stringify({ stage: "B", slice: "all", ms: Date.now() - sliceStarted, concurrency: SLICE_CONCURRENCY }));
    let posts = assemble(summary, slices);
    if (!posts) throw new GenerateError("invalid_output");

    const retryNotes = [
      repeatedFullTitle(posts, product.title) ? TITLE_DUMP_RETRY : "",
      telegramDirectHooks(posts, tone) ? TELEGRAM_RETRY : "",
      formulaicDirectAsks(posts, tone) ? FORMULA_RETRY : "",
      missingPlayfulAside(posts, tone) ? PLAYFUL_RETRY : "",
      missingListedPrice(posts, product) ? PRICE_RETRY : "",
      listingParrot(posts, product) ? PARROT_RETRY : "",
      genericDetachedHooks(posts, product) ? DETACHED_RETRY : "",
      brandMakesTitleHooks(posts, product) ? BRAND_MAKES_RETRY : "",
      metaListingHooks(posts) ? META_RETRY : "",
    ]
      .filter(Boolean)
      .join(" ");
    const redo = async (slice: StageBSlice, note: string) => {
      const hit = await writeSlice(slice, stageBProduct, tone, stageA, note, 1);
      if (slice === "reels") slices.reels = hit.data as SliceData["reels"];
      if (slice === "stories") slices.stories = hit.data as SliceData["stories"];
      if (slice === "carousel") slices.carousel = hit.data as SliceData["carousel"];
      if (slice === "captions") slices.captions = hit.data as SliceData["captions"];
      if (slice === "ads") slices.ads = hit.data as SliceData["ads"];
      remember(hit);
    };
    if (retryNotes) {
      const targets: StageBSlice[] = [];
      if (/Reel hook|spoken|wry|listing fact|Brand makes|meta hook|reprinted listing/i.test(retryNotes)) {
        targets.push("reels");
      }
      if (/price|captions|reprinted listing/i.test(retryNotes)) targets.push("captions", "ads");
      const unique = [...new Set(targets.length ? targets : (["reels"] as StageBSlice[]))];
      await Promise.all(unique.map((slice) => redo(slice, retryNotes)));
      posts = assemble(summary, slices) ?? posts;
      onProgress?.({ kind: "slice", slice: "reels", posts: snapshot(summary, slices), elapsedMs: Date.now() - started });
    }
    if (listingParrot(posts, product)) {
      await Promise.all((["reels", "captions", "ads"] as StageBSlice[]).map((slice) => redo(slice, PARROT_RETRY)));
      posts = assemble(summary, slices) ?? posts;
      onProgress?.({ kind: "slice", slice: "reels", posts: snapshot(summary, slices), elapsedMs: Date.now() - started });
    }
    posts = salvageListingParrot(posts, product);
    posts = stripVoiceLabels(posts);
    const firstHits = checkContentSafety(posts, inputText);
    if (firstHits.length === 0) return posts;
    const fields = firstHits.map((hit) => hit.field).join(" ");
    const safetyTargets: StageBSlice[] = [];
    if (/reel/i.test(fields)) safetyTargets.push("reels");
    if (/stor/i.test(fields)) safetyTargets.push("stories");
    if (/carousel/i.test(fields)) safetyTargets.push("carousel");
    if (/caption/i.test(fields)) safetyTargets.push("captions");
    if (/ad_/i.test(fields) || /product_summary/i.test(fields)) safetyTargets.push("ads");
    const safetyUnique = [...new Set(safetyTargets.length ? safetyTargets : STAGE_B_SLICES)];
    await Promise.all(safetyUnique.map((slice) => redo(slice, safetyRetryNote(firstHits))));
    const retried = stripVoiceLabels(salvageListingParrot(assemble(summary, slices) ?? posts, product));
    if (checkContentSafety(retried, inputText).length > 0) {
      throw new GenerateError("invalid_output");
    }
    return retried;
  })();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const posts = await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ProviderError("timeout")), RUN_TIMEOUT_MS);
      }),
    ]);
    return { posts, provider, model };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
