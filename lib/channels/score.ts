export const SCORE_THRESHOLD = 50;
export const STALE_POST_DAYS = 14;
export const OPPORTUNITY_MAX_AGE_HOURS = 72;
export const SPAM_WINDOW_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

const SELF_PROMO_PATTERNS = [
  /no self[- ]?promo/i,
  /no advertising/i,
  /no ads?\b/i,
  /self[- ]?promotion is not allowed/i,
  /don'?t (advertise|promote|spam)/i,
  /no spam/i,
];

const ALLOWED_FORMAT_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /show[- ]?off saturday/i, label: "Show-off Saturday" },
  { pattern: /feedback (thread|friday)/i, label: "Feedback thread" },
  { pattern: /self[- ]?promo(tion)? (thread|saturday|sunday|day)/i, label: "Self-promo thread" },
  { pattern: /weekly (thread|promotion|promo)/i, label: "Weekly promo thread" },
  { pattern: /share your (project|product|store)/i, label: "Share-your-project thread" },
];

export type ScoreInput = {
  now: number;
  subscriberCount: number | null;
  recentPostTimes: number[];
  rulesText: string;
  relevance: number | null;
  /** No live activity data. Score activity as neutral instead of eliminating the channel. */
  activityUnknown?: boolean;
};

export const NEUTRAL_ACTIVITY = 15;

export type ScoreBreakdown = {
  activity: number;
  relevance: number | null;
  promotionFit: number;
  audience: number;
  total: number | null;
  rejected: boolean;
  rejectionReason: string | null;
  allowedFormat: string | null;
  selfPromoBanned: boolean;
  postsLast7d: number;
  lastPostAgeDays: number | null;
};

export function postsInWindow(times: number[], now: number, windowMs: number): number {
  return times.filter((t) => now - t <= windowMs && now - t >= 0).length;
}

export function activityScore(input: { now: number; recentPostTimes: number[] }): {
  score: number;
  postsLast7d: number;
  lastPostAgeDays: number | null;
  stale: boolean;
} {
  const times = input.recentPostTimes.filter((t) => t <= input.now);
  if (times.length === 0) {
    return { score: 0, postsLast7d: 0, lastPostAgeDays: null, stale: true };
  }
  const newest = Math.max(...times);
  const ageDays = (input.now - newest) / DAY_MS;
  const postsLast7d = postsInWindow(times, input.now, 7 * DAY_MS);
  if (ageDays > STALE_POST_DAYS) {
    return { score: 0, postsLast7d, lastPostAgeDays: ageDays, stale: true };
  }
  const volume = Math.min(20, postsLast7d);
  const freshness = Math.max(0, 10 - ageDays);
  return {
    score: Math.round(Math.min(30, volume + freshness)),
    postsLast7d,
    lastPostAgeDays: ageDays,
    stale: false,
  };
}

export function promotionFitScore(rulesText: string): {
  score: number;
  selfPromoBanned: boolean;
  allowedFormat: string | null;
} {
  const text = rulesText || "";
  const selfPromoBanned = SELF_PROMO_PATTERNS.some((p) => p.test(text));
  const match = ALLOWED_FORMAT_PATTERNS.find((f) => f.pattern.test(text));
  let score = 12;
  if (selfPromoBanned) score -= 10;
  if (match) score += 13;
  return {
    score: Math.max(0, Math.min(25, score)),
    selfPromoBanned,
    allowedFormat: match?.label ?? null,
  };
}

export function audienceScore(subscriberCount: number | null): number {
  if (!subscriberCount || subscriberCount <= 0) return 0;
  const scaled = (Math.log10(subscriberCount) / Math.log10(1_000_000)) * 15;
  return Math.round(Math.max(0, Math.min(15, scaled)));
}

export function scoreChannel(input: ScoreInput): ScoreBreakdown {
  const activity = activityScore(input);
  const fit = promotionFitScore(input.rulesText);
  const audience = audienceScore(input.subscriberCount);

  if (input.activityUnknown) {
    const relevance = input.relevance === null ? null : Math.max(0, Math.min(30, Math.round(input.relevance)));
    const total = relevance === null ? null : NEUTRAL_ACTIVITY + relevance + fit.score + audience;
    return {
      activity: NEUTRAL_ACTIVITY,
      relevance,
      promotionFit: fit.score,
      audience,
      total,
      rejected: total !== null && total < SCORE_THRESHOLD,
      rejectionReason: total !== null && total < SCORE_THRESHOLD ? `Score ${total} is below ${SCORE_THRESHOLD}.` : null,
      allowedFormat: fit.allowedFormat,
      selfPromoBanned: fit.selfPromoBanned,
      postsLast7d: 0,
      lastPostAgeDays: null,
    };
  }

  if (activity.stale) {
    return {
      activity: 0,
      relevance: input.relevance,
      promotionFit: fit.score,
      audience,
      total: null,
      rejected: true,
      rejectionReason: "Last post is older than 14 days.",
      allowedFormat: fit.allowedFormat,
      selfPromoBanned: fit.selfPromoBanned,
      postsLast7d: activity.postsLast7d,
      lastPostAgeDays: activity.lastPostAgeDays,
    };
  }

  const relevance = input.relevance === null ? null : Math.max(0, Math.min(30, Math.round(input.relevance)));
  const total = relevance === null ? null : activity.score + relevance + fit.score + audience;
  return {
    activity: activity.score,
    relevance,
    promotionFit: fit.score,
    audience,
    total,
    rejected: total !== null && total < SCORE_THRESHOLD,
    rejectionReason: total !== null && total < SCORE_THRESHOLD ? `Score ${total} is below ${SCORE_THRESHOLD}.` : null,
    allowedFormat: fit.allowedFormat,
    selfPromoBanned: fit.selfPromoBanned,
    postsLast7d: activity.postsLast7d,
    lastPostAgeDays: activity.lastPostAgeDays,
  };
}

export function isOpportunity(postedAt: number, now: number): boolean {
  const age = now - postedAt;
  return age >= 0 && age < OPPORTUNITY_MAX_AGE_HOURS * 60 * 60 * 1000;
}

const SELLER_SIGNALS = [/\bshop\b/i, /link in bio/i, /new product/i, /handmade/i, /\betsy\b/i, /\bstore\b/i];

export const IG_STALE_HOURS = 72;
export const IG_PASSIVE_DAYS = 14;
export const IG_WEEKLY_HASHTAG_LIMIT = 30;

export function sellerSignalCount(caption: string): number {
  return SELLER_SIGNALS.filter((p) => p.test(caption)).length;
}

export function scoreInstagramPost(input: {
  now: number;
  postedAt: number;
  likeCount: number;
  commentCount: number;
  caption: string;
  relevance: number | null;
}): ScoreBreakdown {
  const ageHours = (input.now - input.postedAt) / (60 * 60 * 1000);
  if (ageHours > IG_STALE_HOURS) {
    return {
      activity: 0,
      relevance: input.relevance,
      promotionFit: 0,
      audience: 0,
      total: null,
      rejected: true,
      rejectionReason: "Post is older than 72 hours.",
      allowedFormat: null,
      selfPromoBanned: false,
      postsLast7d: 0,
      lastPostAgeDays: ageHours / 24,
    };
  }
  const engagement = Math.min(40, Math.round(Math.log10(1 + input.likeCount + input.commentCount * 3) * 12));
  const signals = Math.min(30, sellerSignalCount(input.caption) * 10);
  const relevance = input.relevance === null ? null : Math.max(0, Math.min(30, Math.round(input.relevance)));
  const total = relevance === null ? null : Math.min(100, engagement + signals + relevance);
  return {
    activity: engagement,
    relevance,
    promotionFit: signals,
    audience: 0,
    total,
    rejected: total !== null && total < SCORE_THRESHOLD,
    rejectionReason: total !== null && total < SCORE_THRESHOLD ? `Score ${total} is below ${SCORE_THRESHOLD}.` : null,
    allowedFormat: null,
    selfPromoBanned: false,
    postsLast7d: 0,
    lastPostAgeDays: ageHours / 24,
  };
}

export function isPassiveAccount(lastPostAt: number | null, now: number): boolean {
  if (lastPostAt === null) return true;
  return now - lastPostAt > IG_PASSIVE_DAYS * 24 * 60 * 60 * 1000;
}

export function spamWarning(lastPostedAt: number | null, now: number): boolean {
  if (lastPostedAt === null) return false;
  return now - lastPostedAt < SPAM_WINDOW_DAYS * DAY_MS;
}
