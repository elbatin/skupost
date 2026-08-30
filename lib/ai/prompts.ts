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

audience: one sentence, who buys this and why.
angles: exactly 3 distinct sales angles (not slogans).
objections: exactly 3 real purchase objections a US shopper might have.`;

export function stageAUser(product: ProductDraft): string {
  return `Product name: ${field(product.title)}
Description: ${field(product.description)}
Price: ${field(product.price)} ${field(product.currency)}
Brand: ${field(product.brand)}`;
}

export function stageBSystem(tone: BrandTone): string {
  return `You write social posts for a US shop. English only. Reply with JSON only. No markdown. No extra keys.

Tone:
${TONE_BLOCKS[tone]}

Platform rules:
- Reels: 3 items. hook in the first line, spoken script 8–15 seconds, on_screen_text 2–5 short lines, one cta.
- Carousel: 5 to 7 slides. First slide is the hook. Last slide is the cta. caption is the Instagram caption.
- Stories: exactly 5. idea is the frame concept, text is on-screen copy.
- captions: exactly 2 objects, platforms instagram then tiktok. hashtags 3–8, no spaces in a tag.
- ad_copy: exactly 2. angle names the approach, primary_text is the ad body, headline is short.

Schema:
{"product_summary":{"one_liner":"string","audience":"string","key_benefits":["string","string","string"]},"reels":[{"hook":"string","script":"string","on_screen_text":["string"],"cta":"string"}],"carousel":{"slides":[{"headline":"string","body":"string"}],"caption":"string"},"stories":[{"idea":"string","text":"string"}],"captions":[{"platform":"instagram","text":"string","hashtags":["string"]},{"platform":"tiktok","text":"string","hashtags":["string"]}],"ad_copy":[{"angle":"string","primary_text":"string","headline":"string"}]}`;
}

export function stageBUser(product: ProductDraft, stageA: StageAResult): string {
  return `Product name: ${field(product.title)}
Description: ${field(product.description)}
Price: ${field(product.price)} ${field(product.currency)}
Brand: ${field(product.brand)}

Audience: ${stageA.audience}
Sales angles:
1. ${stageA.angles[0]}
2. ${stageA.angles[1]}
3. ${stageA.angles[2]}
Objections to answer:
1. ${stageA.objections[0]}
2. ${stageA.objections[1]}
3. ${stageA.objections[2]}`;
}
