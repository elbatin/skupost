import type { BrandTone } from "@/lib/ai/types";

export const TONE_BLOCKS: Record<BrandTone, string> = {
  direct:
    "Short, plain lines. State the benefit, then the ask. Max 2 sentences per card. No adjectives.",
  playful:
    "Light wit, no emoji. Make the product human. A touch of humor but product stays center.",
  premium:
    "Longer form, quality language. Surface craft and material detail. Reader already wants it — satisfy, don't sell.",
};
