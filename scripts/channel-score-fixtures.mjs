import assert from "node:assert/strict";
import {
  activityScore,
  audienceScore,
  isOpportunity,
  promotionFitScore,
  scoreChannel,
  spamWarning,
} from "../lib/channels/score.ts";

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

console.log("channel score fixtures passed");
