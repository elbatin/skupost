import {
  LAUNCH_DISCOUNT_CODE,
  LIST_PRICE_PRO,
  LIST_PRICE_STARTER,
  launchAmount,
} from "@/lib/polar/launch-offer";

export const HOME_FAQ = [
  {
    question: "How does Skupost generate posts?",
    answer:
      "You paste a public product page URL. Skupost reads the name, description, price, brand, and image from Amazon, Shopify, IKEA, Nike, Uniqlo, Allbirds, Apple, and other open listings, then writes text posts: 3 Reels, 1 carousel (5–7 slides), 5 Stories, 2 captions, and 2 ads. If a shop blocks the read, type the listing in Generate.",
  },
  {
    question: "Does it create images or video?",
    answer:
      "No. Skupost writes the words — Reels scripts, captions, Stories, ads. You still shoot the product.",
  },
  {
    question: "How much does it cost?",
    answer:
      `Starter is $${launchAmount(LIST_PRICE_STARTER)} for 30 generations each period (list $${LIST_PRICE_STARTER}). Pro is $${launchAmount(LIST_PRICE_PRO)} for 150 (list $${LIST_PRICE_PRO}). Signed-in accounts also have 3 free generations before a paid plan. Code ${LAUNCH_DISCOUNT_CODE} is applied at checkout.`,
  },
  {
    question: "Can I try it without signing up?",
    answer:
      "Yes. Paste a public product link on the landing page. Log in to claim posts, keep a history, and use more generations on a plan.",
  },
  {
    question: "What platforms does it write for?",
    answer:
      "Each generation includes Reels, carousel slides, Stories, Instagram and TikTok captions, and ad copy.",
  },
  {
    question: "What if the shop blocks the read?",
    answer:
      "Some shops (Etsy, Target, Best Buy, Wayfair, Adidas, Sephora, H&M, Costco, Lululemon, Shein, Gymshark, Hepsiburada) show a captcha, login wall, or drop the request. Open Generate — the link stays filled — type the name and a short description, then write the posts.",
  },
] as const;
