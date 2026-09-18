import type { BrandTone } from "@/lib/ai/types";
import { TONE_BLOCKS } from "@/lib/ai/tones";
import type { ProductDraft } from "@/lib/extract/types";
import type { StageAResult } from "@/lib/ai/schema";

function field(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "not provided";
}

export const STAGE_A_SYSTEM = `You are a merchandiser for a US online shop. Reply with JSON only. No markdown. No keys other than the schema.

Schema:
{"audience":"string","angles":["string","string","string"],"objections":["string","string","string"]}

audience: one sentence on who this is for, without guessing age, gender, or lifestyle unless the product text states it. Prefer 'anyone who wants X' over a demographic.
angles: exactly 3 distinct sales angles (not slogans).
objections: exactly 3 real purchase objections a US shopper might have.`;

function productFacts(product: ProductDraft): string {
  const priceLine =
    product.price?.trim()
      ? `Price: ${product.price.trim()}${product.currency?.trim() ? ` ${product.currency.trim()}` : ""}`
      : "Price: not listed. Do not invent a price, a discount, or a dollar amount.";
  const brandLine = product.brand?.trim()
    ? `Brand: ${product.brand.trim()}`
    : "Brand: not listed. Do not invent a brand name.";
  return `Product name: ${field(product.title)}
${brandLine}
${priceLine}
Listing facts (use only these; do not invent materials, sizes, or benefits):
${field(product.description)}`;
}

export function stageAUser(product: ProductDraft): string {
  return productFacts(product);
}

export function stageBSystem(tone: BrandTone): string {
  return `You write social posts. Reply with JSON only. No markdown. No extra keys. Write the posts in English even if the product listing is in another language. Keep names, sizes, and materials as given.

Active voice for this run: ${tone.toUpperCase()}. Direct, Playful, and Premium must sound different from each other. Do not write the words Direct, Playful, or Premium in the posts. Follow the Tone block. Do not drift.

Tone:
${TONE_BLOCKS[tone]}

Only use facts explicitly given above. Do not invent specifications, materials, dimensions, weight, certifications, or features. Do not assume or state a target audience (age, gender, lifestyle) unless it is explicitly given — write for 'anyone who wants X' style framing instead of guessing who the buyer is. Do not claim a function or benefit (e.g. pest deterrent, hypoallergenic, eco-friendly) unless it is explicitly stated in the input. Do not make negative claims ('no dyes', 'no chemicals', 'cruelty-free') unless explicitly stated. When in doubt, describe only what is given and let the product speak for itself. If a price is listed, use that exact amount (and currency if given) at least once in captions and at least once in ad_copy. Never invent a different price. Captions should include the product name or a short form of it. Vary the three Reel hooks — do not paste the full product title into every hook. Direct hooks are spoken sentences, not 'Name. 16.99 USD.' or 'Name is listed at 100 USD.' — keep the price in captions and ads, not as the whole hook. Do not reprint listing sentences. If the listing says a table is easy to assemble and 21 5/8 inches, say that in a camera line; do not paste 'easy to use for various needs' into every field.

Platform rules:
- Reels: 3 items. hook in the first line, spoken script 8–15 seconds, on_screen_text 2–5 short lines, one cta.
- Carousel: 5 to 7 slides. First slide is the hook. Last slide is the cta. caption is the Instagram caption.
- Stories: exactly 5. idea is the frame concept, text is on-screen copy.
- captions: exactly 2 objects, platforms instagram then tiktok. hashtags 3–8, no spaces in a tag.
- ad_copy: exactly 2. angle names the approach, primary_text is the ad body, headline is short.

Schema:
{"product_summary":{"one_liner":"string","audience":"string","key_benefits":["string","string","string"]},"reels":[{"hook":"string","script":"string","on_screen_text":["string"],"cta":"string"}],"carousel":{"slides":[{"headline":"string","body":"string"}],"caption":"string"},"stories":[{"idea":"string","text":"string"}],"captions":[{"platform":"instagram","text":"string","hashtags":["string"]},{"platform":"tiktok","text":"string","hashtags":["string"]}],"ad_copy":[{"angle":"string","primary_text":"string","headline":"string"}]}`;
}

export function stageBUser(
  product: ProductDraft,
  stageA: StageAResult,
  extra?: string,
): string {
  const base = `${productFacts(product)}

Audience: ${stageA.audience}
Sales angles:
1. ${stageA.angles[0]}
2. ${stageA.angles[1]}
3. ${stageA.angles[2]}
Objections to answer:
1. ${stageA.objections[0]}
2. ${stageA.objections[1]}
3. ${stageA.objections[2]}`;
  return extra ? `${base}\n\n${extra}` : base;
}
