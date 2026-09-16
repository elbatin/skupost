import type { BrandTone } from "@/lib/ai/types";

export const TONE_BLOCKS: Record<BrandTone, string> = {
  direct:
    "VOICE = DIRECT. Telegram-short. Benefit, then ask. Max 2 sentences in hook, script, and cta. Zero adjectives, zero jokes, zero atmosphere. Nouns, numbers, and the product name only.",
  playful:
    "VOICE = PLAYFUL. One wry human aside is required (a small joke or a knowing line). No emoji. The product stays the subject — never a luxury catalog, never a slogan mill.",
  premium:
    "VOICE = PREMIUM. Unhurried, specific, slightly longer. Linger on what the listing actually names (fit, count, size, color, use). Forbidden: punchlines, bargain math, 'most X fail', inventing materials, sounding like Direct or Playful.",
};
