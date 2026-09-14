import type { BrandTone } from "@/lib/ai/types";

export const TONE_BLOCKS: Record<BrandTone, string> = {
  direct:
    "VOICE = DIRECT. Short, plain lines. State the benefit, then the ask. Max 2 sentences per card (hook, script, cta each). No adjectives. No metaphors. No humor. Numbers and nouns only.",
  playful:
    "VOICE = PLAYFUL. Light wit, no emoji. Make the product human — it can have a personality, a wry aside, a small joke. Humor is a seasoning, not the meal; the product stays center. Never stiff, never luxury-catalog.",
  premium:
    "VOICE = PREMIUM. Calm, specific, slightly longer lines. Name the canvas, the carry, the lasting construction. The reader already wants it — satisfy, don't sell. Forbidden: comparing to cheap bags, 'most totes fail', bargain math, punchline hooks, 'once' as a deal.",
};
