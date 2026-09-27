export type PromoRule = "allowed" | "feedback-thread-only" | "no-promo";

export type SeedChannel = {
  name: string;
  platform: string;
  url: string;
  audience: number;
  promo: PromoRule;
  allowedThread: string | null;
  note: string;
};

const reddit = (name: string, audience: number, promo: PromoRule, allowedThread: string | null): SeedChannel => ({
  name: `r/${name}`,
  platform: "reddit",
  url: `https://www.reddit.com/r/${name}`,
  audience,
  promo,
  allowedThread,
  note: "Ecommerce and seller community.",
});

export const SEED_CHANNELS: SeedChannel[] = [
  reddit("shopify", 220_000, "no-promo", null),
  reddit("ecommerce", 180_000, "feedback-thread-only", "Weekly feedback thread"),
  reddit("EtsySellers", 95_000, "no-promo", null),
  reddit("Etsy", 260_000, "no-promo", null),
  reddit("smallbusiness", 1_600_000, "feedback-thread-only", "Weekly self-promotion thread"),
  reddit("Entrepreneur", 2_400_000, "feedback-thread-only", "Weekly feedback thread"),
  reddit("dropship", 150_000, "allowed", null),
  reddit("FulfillmentByAmazon", 120_000, "no-promo", null),
  reddit("AmazonSeller", 70_000, "no-promo", null),
  reddit("TikTokShop", 25_000, "allowed", null),
  reddit("SideProject", 320_000, "feedback-thread-only", "Share your project thread"),
  reddit("SaaS", 180_000, "feedback-thread-only", "Feedback thread"),
  reddit("socialmedia", 220_000, "no-promo", null),
  reddit("InstagramMarketing", 60_000, "allowed", null),
  reddit("content_marketing", 140_000, "no-promo", null),
  reddit("startups", 1_300_000, "feedback-thread-only", "Share your startup thread"),
  reddit("marketing", 600_000, "no-promo", null),
  reddit("Flipping", 420_000, "no-promo", null),
  reddit("AmazonFBA", 90_000, "allowed", null),
  reddit("printondemand", 55_000, "allowed", null),

  {
    name: "Shopify Community",
    platform: "forum",
    url: "https://community.shopify.com",
    audience: 900_000,
    promo: "no-promo",
    allowedThread: null,
    note: "Official Shopify forum. Answer questions, never pitch.",
  },
  {
    name: "Etsy Community Forums",
    platform: "forum",
    url: "https://community.etsy.com",
    audience: 600_000,
    promo: "no-promo",
    allowedThread: null,
    note: "Official Etsy forum. Seller questions only.",
  },
  {
    name: "Amazon Seller Forums",
    platform: "forum",
    url: "https://sellercentral.amazon.com/forums",
    audience: 400_000,
    promo: "no-promo",
    allowedThread: null,
    note: "Seller Central account required.",
  },
  {
    name: "Indie Hackers groups",
    platform: "forum",
    url: "https://www.indiehackers.com/groups",
    audience: 120_000,
    promo: "feedback-thread-only",
    allowedThread: "Group feedback posts",
    note: "Maker groups. Feedback posts are welcome.",
  },

  {
    name: "Shopify Entrepreneurs",
    platform: "facebook",
    url: "https://www.facebook.com/groups/shopifyentrepreneurs",
    audience: 180_000,
    promo: "feedback-thread-only",
    allowedThread: "Weekly promo thread",
    note: "Membership required before posting.",
  },
  {
    name: "Shopify Store Owners & Entrepreneurs",
    platform: "facebook",
    url: "https://www.facebook.com/groups/shopifystoreowners",
    audience: 90_000,
    promo: "no-promo",
    allowedThread: null,
    note: "Membership required before posting.",
  },
  {
    name: "Etsy Sellers Unite",
    platform: "facebook",
    url: "https://www.facebook.com/groups/etsysellersunite",
    audience: 70_000,
    promo: "feedback-thread-only",
    allowedThread: "Self-promo Saturday",
    note: "Membership required before posting.",
  },
  {
    name: "Small Business Owners Community",
    platform: "facebook",
    url: "https://www.facebook.com/groups/smallbusinessownerscommunity",
    audience: 250_000,
    promo: "feedback-thread-only",
    allowedThread: "Weekly promo thread",
    note: "Membership required before posting.",
  },

  {
    name: "Ecommerce Elites",
    platform: "discord",
    url: "https://discord.com/invite/ecommerce",
    audience: 15_000,
    promo: "feedback-thread-only",
    allowedThread: "Feedback channel",
    note: "Discord server. Use the feedback channel only.",
  },
  {
    name: "Indie Worldwide",
    platform: "slack",
    url: "https://indieworldwide.co",
    audience: 8_000,
    promo: "feedback-thread-only",
    allowedThread: "Show and tell",
    note: "Slack community for indie makers.",
  },
  {
    name: "WIP Chat",
    platform: "slack",
    url: "https://wip.co",
    audience: 4_000,
    promo: "allowed",
    allowedThread: null,
    note: "Maker community. Shipping updates are the norm.",
  },
  {
    name: "Online Geniuses",
    platform: "slack",
    url: "https://onlinegeniuses.com",
    audience: 30_000,
    promo: "no-promo",
    allowedThread: null,
    note: "Marketing Slack. Contribute before mentioning a product.",
  },
];

export function promoToRules(channel: SeedChannel): string {
  if (channel.promo === "allowed") return "Promotion is allowed when it is relevant to the discussion.";
  if (channel.promo === "feedback-thread-only") {
    return `Promotion only inside the ${channel.allowedThread ?? "feedback thread"}.`;
  }
  return "No self-promotion. No advertising. Start a useful discussion and mention a product only if someone asks.";
}
