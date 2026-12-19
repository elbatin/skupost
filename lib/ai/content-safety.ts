import type { GenerationOutput } from "@/lib/ai/schema";

export const RISK_PHRASES = {
  functionHealth: [
    "repellent",
    "repels",
    "deters",
    "deterrent",
    "kills",
    "cures",
    "treats",
    "prevents",
    "antibacterial",
    "antimicrobial",
    "hypoallergenic",
    "germ",
  ],
  purityAbsence: [
    "chemical-free",
    "chemical free",
    "no chemicals",
    "non-toxic",
    "nontoxic",
    "toxin-free",
    "all-natural",
    "100% natural",
    "eco-friendly",
    "cruelty-free",
    "vegan",
    "organic",
    "no synthetics",
    "synthetic-free",
    "artificial-free",
    "no artificial",
  ],
} as const;

const ALL_PHRASES = [...RISK_PHRASES.functionHealth, ...RISK_PHRASES.purityAbsence];

export type SafetyViolation = { phrase: string; field: string };

function collectFields(output: GenerationOutput): Array<{ field: string; text: string }> {
  const rows: Array<{ field: string; text: string }> = [
    { field: "product_summary.one_liner", text: output.product_summary.one_liner },
    { field: "product_summary.audience", text: output.product_summary.audience },
    ...output.product_summary.key_benefits.map((text, i) => ({
      field: `product_summary.key_benefits[${i}]`,
      text,
    })),
    { field: "carousel.caption", text: output.carousel.caption },
  ];
  output.reels.forEach((reel, i) => {
    rows.push(
      { field: `reels[${i}].hook`, text: reel.hook },
      { field: `reels[${i}].script`, text: reel.script },
      { field: `reels[${i}].cta`, text: reel.cta },
      ...reel.on_screen_text.map((text, j) => ({
        field: `reels[${i}].on_screen_text[${j}]`,
        text,
      })),
    );
  });
  output.carousel.slides.forEach((slide, i) => {
    rows.push(
      { field: `carousel.slides[${i}].headline`, text: slide.headline },
      { field: `carousel.slides[${i}].body`, text: slide.body },
    );
  });
  output.stories.forEach((story, i) => {
    rows.push(
      { field: `stories[${i}].idea`, text: story.idea },
      { field: `stories[${i}].text`, text: story.text },
    );
  });
  output.captions.forEach((caption, i) => {
    rows.push(
      { field: `captions[${i}].text`, text: caption.text },
      ...caption.hashtags.map((text, j) => ({
        field: `captions[${i}].hashtags[${j}]`,
        text,
      })),
    );
  });
  output.ad_copy.forEach((ad, i) => {
    rows.push(
      { field: `ad_copy[${i}].angle`, text: ad.angle },
      { field: `ad_copy[${i}].primary_text`, text: ad.primary_text },
      { field: `ad_copy[${i}].headline`, text: ad.headline },
    );
  });
  return rows;
}

function inputAllows(phrase: string, inputLower: string): boolean {
  const p = phrase.toLowerCase();
  if (inputLower.includes(p)) return true;
  const compact = p.replace(/[\s-]+/g, "");
  const inputCompact = inputLower.replace(/[\s-]+/g, "");
  if (compact.length >= 6 && inputCompact.includes(compact)) return true;
  if (p.endsWith("s") && inputLower.includes(p.slice(0, -1))) return true;
  if (!p.endsWith("s") && inputLower.includes(`${p}s`)) return true;
  return false;
}

export function checkContentSafety(
  output: GenerationOutput,
  inputText: string,
): SafetyViolation[] {
  const inputLower = inputText.toLowerCase();
  const violations: SafetyViolation[] = [];
  for (const { field, text } of collectFields(output)) {
    const hay = text.toLowerCase();
    for (const phrase of ALL_PHRASES) {
      if (!hay.includes(phrase.toLowerCase())) continue;
      if (inputAllows(phrase, inputLower)) continue;
      violations.push({ phrase, field });
    }
  }
  return violations;
}

export function safetyRetryNote(violations: SafetyViolation[]): string {
  const phrases = [...new Set(violations.map((row) => row.phrase))].join(", ");
  return `Your previous reply used these words or phrases that are not supported by the input: ${phrases}. Rewrite without them or any similar claim. Describe only what was given.`;
}
