import assert from "node:assert/strict";
import {
  NEUTRAL_ACTIVITY,
  activityScore,
  audienceScore,
  isOpportunity,
  isPassiveAccount,
  promotionFitScore,
  scoreChannel,
  scoreInstagramPost,
  sellerSignalCount,
  spamWarning,
} from "../lib/channels/score.ts";
import { classifyStatus } from "../lib/channels/directories.ts";
import { SEED_CHANNELS } from "../lib/channels/seed.ts";
import { IG_PUBLIC_HASHTAGS } from "../lib/channels/hashtags.ts";

const now = Date.UTC(2026, 8, 27);

const fresh = activityScore({
  now,
  recentPostTimes: [now - 2 * 86_400_000, now - 5 * 86_400_000, now - 6 * 86_400_000],
});
assert.equal(fresh.stale, false);
assert.equal(fresh.postsLast7d, 3);
assert.ok(fresh.score > 0 && fresh.score <= 30);

const stale = activityScore({ now, recentPostTimes: [now - 20 * 86_400_000] });
assert.equal(stale.stale, true);
assert.equal(stale.score, 0);

const empty = activityScore({ now, recentPostTimes: [] });
assert.equal(empty.stale, true);

const banned = promotionFitScore("Rule 1: No self-promotion. No advertising of any kind.");
assert.equal(banned.selfPromoBanned, true);
assert.equal(banned.allowedFormat, null);
assert.ok(banned.score < 12);

const allowed = promotionFitScore("Promos go in the weekly Show-off Saturday thread only.");
assert.equal(allowed.selfPromoBanned, false);
assert.equal(allowed.allowedFormat, "Show-off Saturday");
assert.ok(allowed.score > 12);

assert.equal(audienceScore(0), 0);
assert.equal(audienceScore(1_000_000), 15);
assert.ok(audienceScore(10_000) > audienceScore(100));
assert.ok(audienceScore(10_000) < 15);

const eliminated = scoreChannel({
  now,
  subscriberCount: 50_000,
  recentPostTimes: [now - 30 * 86_400_000],
  rulesText: "",
  relevance: 25,
});
assert.equal(eliminated.rejected, true);
assert.equal(eliminated.total, null);
assert.match(eliminated.rejectionReason ?? "", /14 days/);

const kept = scoreChannel({
  now,
  subscriberCount: 100_000,
  recentPostTimes: Array.from({ length: 12 }, (_, i) => now - i * 86_400_000),
  rulesText: "Feedback Friday thread is open for tool posts.",
  relevance: 28,
});
assert.equal(kept.rejected, false);
assert.ok((kept.total ?? 0) >= 50);
assert.equal(kept.allowedFormat, "Feedback thread");

const low = scoreChannel({
  now,
  subscriberCount: 10,
  recentPostTimes: [now - 10 * 86_400_000],
  rulesText: "No advertising. No spam.",
  relevance: 2,
});
assert.equal(low.rejected, true);
assert.match(low.rejectionReason ?? "", /below 50/);

const unconfigured = scoreChannel({
  now,
  subscriberCount: 100_000,
  recentPostTimes: [now - 86_400_000],
  rulesText: "",
  relevance: null,
});
assert.equal(unconfigured.total, null);
assert.equal(unconfigured.rejected, false);

assert.equal(isOpportunity(now - 10 * 3_600_000, now), true);
assert.equal(isOpportunity(now - 80 * 3_600_000, now), false);

assert.equal(spamWarning(null, now), false);
assert.equal(spamWarning(now - 3 * 86_400_000, now), true);
assert.equal(spamWarning(now - 20 * 86_400_000, now), false);

assert.equal(classifyStatus(200), "up");
assert.equal(classifyStatus(301), "up");
assert.equal(classifyStatus(403), "bot_protected");
assert.equal(classifyStatus(429), "bot_protected");
assert.equal(classifyStatus(503), "bot_protected");
assert.equal(classifyStatus(404), "dead");
assert.equal(classifyStatus(410), "dead");
assert.equal(classifyStatus(null), "dead");

assert.equal(sellerSignalCount("handmade shop, new product, link in bio"), 4);
assert.equal(sellerSignalCount("just a sunset photo"), 0);

const oldPost = scoreInstagramPost({
  now,
  postedAt: now - 96 * 3_600_000,
  likeCount: 500,
  commentCount: 40,
  caption: "new product drop, link in bio",
  relevance: 25,
});
assert.equal(oldPost.rejected, true);
assert.match(oldPost.rejectionReason ?? "", /72 hours/);

const freshPost = scoreInstagramPost({
  now,
  postedAt: now - 5 * 3_600_000,
  likeCount: 200,
  commentCount: 30,
  caption: "handmade shop, new product, link in bio",
  relevance: 28,
});
assert.equal(freshPost.rejected, false);
assert.ok((freshPost.total ?? 0) >= 50);

assert.equal(isPassiveAccount(now - 20 * 86_400_000, now), true);
assert.equal(isPassiveAccount(now - 2 * 86_400_000, now), false);
assert.equal(isPassiveAccount(null, now), true);

const seeded = scoreChannel({
  now,
  subscriberCount: 50_000,
  recentPostTimes: [],
  rulesText: "No self-promotion. No advertising.",
  relevance: 24,
  activityUnknown: true,
});
assert.equal(seeded.activity, NEUTRAL_ACTIVITY);
assert.equal(seeded.rejected, false);
assert.equal(seeded.lastPostAgeDays, null);
assert.ok((seeded.total ?? 0) >= 50);

assert.ok(SEED_CHANNELS.length >= 30);
assert.equal(new Set(SEED_CHANNELS.map((c) => c.url)).size, SEED_CHANNELS.length);
for (const channel of SEED_CHANNELS) {
  assert.ok(channel.url.startsWith("https://"));
  assert.ok(["allowed", "feedback-thread-only", "no-promo"].includes(channel.promo));
}
assert.equal(IG_PUBLIC_HASHTAGS.length, 8);

console.log("channel score fixtures passed");
