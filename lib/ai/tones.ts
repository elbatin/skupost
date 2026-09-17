import type { BrandTone } from "@/lib/ai/types";

export const TONE_BLOCKS: Record<BrandTone, string> = {
  direct:
    "VOICE = DIRECT. Plain spoken US English a shopper would actually post. One complete spoken sentence per hook — the kind of line you'd say on camera. Lead with one listing fact (size, use, material, what it is). The ask belongs in the CTA, not as a matching question on every hook. Vary the three hooks. No jokes, no mood, no luxury linger. Forbidden: telegram fragments; 'LACK table. 16.99 USD.'; stacking the full product title in every hook; hooks that are only 'Buy [title]. [price]?'; ending a hook with a bare price; ending every hook with 'so grab it' / 'do you want one?' / 'are you ready to buy?'.",
  playful:
    "VOICE = PLAYFUL. One wry human aside is required in a Reel hook and again in the Instagram caption — a small joke or a knowing line, not a spec dump. No emoji. The product stays the subject — never a luxury catalog, never a slogan mill.",
  premium:
    "VOICE = PREMIUM. Unhurried, specific, slightly longer. Linger on what the listing actually names (fit, count, size, color, use). Forbidden: punchlines, bargain math, 'most X fail', inventing materials, sounding like Direct or Playful.",
};
