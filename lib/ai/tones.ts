import type { BrandTone } from "@/lib/ai/types";

export const TONE_BLOCKS: Record<BrandTone, string> = {
  direct:
    "Short sentences. Lead with the benefit. No slang, no jokes, no filler. Speak as a shop owner who respects the buyer’s time.",
  playful:
    "Warm and specific, not chaotic. Light wit is fine; never mock the buyer. Second person. Still name the product and the next step.",
  premium:
    "Calm, precise, sensory. Name materials, fit, and craft. No hype words (amazing, revolutionary, must-have). No emoji.",
};
