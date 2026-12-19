import { DraftError } from "@/lib/channels/ai";
import { captureRouteError } from "@/lib/sentry";
import { upsertChannels, type ChannelUpsert } from "@/lib/admin/channels-db";
import { draftForChannel, draftForDirectory, draftForOpportunity, draftForSeed, draftHashtagPack, draftShowHn, scoreRelevance } from "@/lib/channels/ai";
import { scanBluesky } from "@/lib/channels/bluesky";
import { checkDirectories } from "@/lib/channels/directories";
import { IG_PUBLIC_HASHTAGS, scanInstagram } from "@/lib/channels/instagram";
import { scanReddit, scanRedditPublic } from "@/lib/channels/reddit";
import { SEED_CHANNELS, promoToRules } from "@/lib/channels/seed";
import { isOpportunity, scoreChannel, scoreInstagramPost } from "@/lib/channels/score";
import { hashtagsUsedSince } from "@/lib/admin/channels-db";
import { draftForInstagram } from "@/lib/channels/ai";

export type ScanReport = {
  reddit: "ok" | "not_configured" | "blocked" | "failed";
  hn: "off";
  directories: "ok" | "failed";
  instagram: "ok" | "not_configured" | "failed";
  instagramRemaining: number | null;
  written: number;
  errors: string[];
};

const RELEVANCE_LIMIT = 15;
const DRAFT_LIMIT = 12;
const DRAFT_BATCH = 4;
const AI_CALL_BUDGET = 12;
let aiCallsLeft = AI_CALL_BUDGET;

function failedDraft(err: unknown): { title: string; body: string; status: "failed"; error: string } {
  const message = err instanceof Error && err.message.trim() ? err.message.slice(0, 300) : "The model returned nothing usable.";
  captureRouteError("channel_draft", { error: message }, err);
  return { title: "", body: "", status: "failed", error: message };
}

function withinAiBudget(): boolean {
  if (aiCallsLeft <= 0) return false;
  aiCallsLeft -= 1;
  return true;
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map((item) => run(item)));
  }
}

export async function runScan(): Promise<ScanReport> {
  const report: ScanReport = {
    reddit: "ok",
    hn: "off",
    directories: "ok",
    instagram: "ok",
    instagramRemaining: null,
    written: 0,
    errors: [],
  };
  const items: ChannelUpsert[] = [];
  const now = Date.now();
  aiCallsLeft = AI_CALL_BUDGET;

  const reddit = await scanReddit().catch((err: unknown) => {
    report.reddit = "failed";
    report.errors.push(`reddit:${String(err)}`);
    captureRouteError("channel_scan_reddit", {}, err);
    return null;
  });

  if (reddit && !reddit.configured && !reddit.blocked) {
    const seedNames = SEED_CHANNELS.filter((c) => c.platform === "reddit")
      .slice(0, 6)
      .map((c) => c.name.replace(/^r\//, ""));
    const pub = await scanRedditPublic(seedNames).catch((err: unknown) => {
      report.errors.push(`reddit-public:${String(err)}`);
      return null;
    });
    if (pub?.blocked) report.reddit = "blocked";
    if (pub) {
      report.errors.push(...pub.errors);
      reddit.subreddits = pub.subreddits;
      reddit.opportunities = pub.opportunities;
    }
  }
  if (reddit && (reddit.configured || reddit.subreddits.length > 0)) {
    report.errors.push(...reddit.errors);
    if (reddit.errors.length > 0) {
      captureRouteError("channel_scan_reddit_partial", { errors: reddit.errors.slice(0, 5) });
    }

    let relevanceCalls = 0;
    for (const sub of reddit.subreddits) {
      let relevance: { score: number; reason: string } | null = null;
      if (relevanceCalls < RELEVANCE_LIMIT && withinAiBudget()) {
        relevanceCalls += 1;
        relevance = await scoreRelevance({ name: sub.name, description: sub.description }).catch((err: unknown) => {
          report.errors.push(`relevance:${sub.name}:${String(err)}`);
          return null;
        });
      }
      const score = scoreChannel({
        now,
        subscriberCount: sub.subscribers,
        recentPostTimes: sub.recentPostTimes,
        rulesText: sub.rulesText,
        relevance: relevance?.score ?? null,
      });
      items.push({
        source: "reddit",
        kind: "community",
        name: `r/${sub.name}`,
        url: sub.url,
        subscribers: sub.subscribers,
        description: sub.description,
        rulesText: sub.rulesText,
        scoreActivity: score.activity,
        scoreRelevance: score.relevance,
        scorePromotion: score.promotionFit,
        scoreAudience: score.audience,
        scoreTotal: score.total,
        relevanceReason: relevance?.reason ?? null,
        allowedFormat: score.allowedFormat,
        selfPromoBanned: score.selfPromoBanned,
        rejectionReason: score.rejectionReason,
        meta: { postsLast7d: score.postsLast7d, lastPostAgeDays: score.lastPostAgeDays },
      });
    }

    let drafts = 0;
    for (const post of reddit.opportunities) {
      if (!isOpportunity(post.createdUtcMs, now)) continue;
      const draft =
        drafts < DRAFT_LIMIT && withinAiBudget()
          ? await draftForOpportunity({ title: post.title, body: post.selftext, subreddit: post.subreddit }).catch(
              (err: unknown) => {
                report.errors.push(`draft:${post.id}:${String(err)}`);
                return null;
              },
            )
          : null;
      if (drafts < DRAFT_LIMIT) drafts += 1;
      items.push({
        source: "reddit",
        kind: "opportunity",
        name: post.title || `r/${post.subreddit}`,
        url: post.url,
        description: post.selftext,
        meta: { subreddit: post.subreddit, postedAt: post.createdUtcMs },
        draft,
      });
    }
  }

  const directories = await checkDirectories().catch((err: unknown) => {
    report.directories = "failed";
    report.errors.push(`directories:${String(err)}`);
    captureRouteError("channel_scan_directories", {}, err);
    return null;
  });
  if (directories) {
    for (const dir of directories) {
      const copy = withinAiBudget()
        ? await draftForDirectory({ name: dir.name, note: dir.note }).catch((err: unknown) => {
            report.errors.push(`directory-copy:${dir.name}:${String(err)}`);
            if (!(err instanceof DraftError)) captureRouteError("channel_draft", { name: dir.name }, err);
            return null;
          })
        : null;
      items.push({
        source: "directory",
        kind: "community",
        name: dir.name,
        url: dir.url,
        description: `${dir.note} Submit: ${dir.submitUrl}`,
        meta: {
          submitUrl: dir.submitUrl,
          pricing: dir.pricing,
          state: dir.state,
          status: dir.status,
          copy,
        },
        rejectionReason:
          dir.state === "dead"
            ? `Dead${dir.status ? ` (HTTP ${dir.status})` : ": connection failed"}.`
            : null,
      });
    }

    const showHn = withinAiBudget()
      ? await draftShowHn().catch((err: unknown) => {
          report.errors.push(`show-hn:${String(err)}`);
          return null;
        })
      : null;
    items.push({
      source: "directory",
      kind: "community",
      name: "Show HN",
      url: "https://news.ycombinator.com/submit",
      description: "Hacker News submission. Title plus the maker's first comment.",
      meta: {
        submitUrl: "https://news.ycombinator.com/submit",
        pricing: "free",
        state: "up",
        status: 200,
        showHn: showHn ?? { title: "", firstComment: "" },
      },
    });
  }

  const weekAgoIso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const usedHashtags = await hashtagsUsedSince(weekAgoIso).catch(() => [] as string[]);
  const instagram = await scanInstagram(usedHashtags).catch((err: unknown) => {
    report.instagram = "failed";
    report.errors.push(`instagram:${String(err)}`);
    captureRouteError("channel_scan_instagram", {}, err);
    return null;
  });
  if (instagram && !instagram.configured) report.instagram = "not_configured";
  if (instagram && instagram.configured) {
    report.errors.push(...instagram.errors);
    report.instagramRemaining = instagram.remaining;
    let igDrafts = 0;
    for (const post of instagram.media) {
      const relevance = withinAiBudget()
        ? await scoreRelevance({ name: `#${post.hashtag}`, description: post.caption }).catch(() => null)
        : null;
      const score = scoreInstagramPost({
        now,
        postedAt: post.timestampMs,
        likeCount: post.likeCount,
        commentCount: post.commentCount,
        caption: post.caption,
        relevance: relevance?.score ?? null,
      });
      const drafts =
        !score.rejected && igDrafts < DRAFT_LIMIT && withinAiBudget()
          ? await draftForInstagram({ caption: post.caption, hashtag: post.hashtag }).catch((err: unknown) => {
              report.errors.push(`ig-draft:${post.id}:${String(err)}`);
              return null;
            })
          : null;
      if (!score.rejected && igDrafts < DRAFT_LIMIT) igDrafts += 1;
      items.push({
        source: "instagram",
        kind: "opportunity",
        name: `#${post.hashtag}`,
        url: post.permalink,
        description: post.caption,
        scoreActivity: score.activity,
        scoreRelevance: score.relevance,
        scorePromotion: score.promotionFit,
        scoreTotal: score.total,
        relevanceReason: relevance?.reason ?? null,
        rejectionReason: score.rejectionReason,
        meta: {
          hashtag: post.hashtag,
          likeCount: post.likeCount,
          commentCount: post.commentCount,
          postedAt: post.timestampMs,
          comment: drafts?.comment ?? "",
          dm: drafts?.dm ?? "",
        },
      });
    }
  }

  const liveByName = new Map((reddit?.subreddits ?? []).map((s) => [s.name.toLowerCase(), s]));
  const seedItems: ChannelUpsert[] = SEED_CHANNELS.map((channel) => {
    const live = channel.platform === "reddit" ? liveByName.get(channel.name.replace(/^r\//, "").toLowerCase()) : undefined;
    const rulesText = live?.rulesText || promoToRules(channel);
    const score = scoreChannel({
      now,
      subscriberCount: live?.subscribers || channel.audience,
      recentPostTimes: live?.recentPostTimes ?? [],
      rulesText,
      relevance: null,
      activityUnknown: !live,
    });
    return {
      source: "reddit" as const,
      kind: "community" as const,
      name: channel.name,
      url: channel.url,
      subscribers: live?.subscribers || channel.audience,
      description: channel.note,
      rulesText,
      scoreActivity: score.activity,
      scorePromotion: score.promotionFit,
      scoreAudience: score.audience,
      scoreTotal: score.total,
      allowedFormat: channel.allowedThread ?? score.allowedFormat,
      selfPromoBanned: channel.promo === "no-promo" || score.selfPromoBanned,
      rejectionReason: score.rejectionReason,
      meta: { seeded: true, platform: channel.platform, promo: channel.promo, postsLast7d: score.postsLast7d },
    };
  });

  await inBatches(seedItems, DRAFT_BATCH, async (item) => {
    const channel = SEED_CHANNELS.find((c) => c.url === item.url);
    if (!channel || !withinAiBudget()) return;
    item.draft = await draftForSeed({
      name: channel.name,
      promo: channel.promo,
      allowedThread: channel.allowedThread,
      note: channel.note,
    }).catch((err: unknown) => {
      report.errors.push(`seed-draft:${channel.name}:${String(err)}`);
      return failedDraft(err);
    });
  });
  items.push(...seedItems);

  const bluesky = await scanBluesky().catch((err: unknown) => {
    report.errors.push(`bluesky:${String(err)}`);
    captureRouteError("channel_scan_bluesky", {}, err);
    return null;
  });
  if (bluesky) {
    report.errors.push(...bluesky.errors);
    const bskyItems: ChannelUpsert[] = bluesky.posts.map((post) => ({
      source: "directory" as const,
      kind: "opportunity" as const,
      name: post.author ? `@${post.author}` : "Bluesky",
      url: post.url,
      description: post.text,
      meta: { bluesky: true, query: post.query, postedAt: post.createdAtMs },
    }));
    await inBatches(bskyItems.slice(0, DRAFT_LIMIT), DRAFT_BATCH, async (item) => {
      if (!withinAiBudget()) return;
      const relevance = await scoreRelevance({ name: item.name, description: item.description ?? "" }).catch(() => null);
      item.scoreRelevance = relevance?.score ?? null;
      item.relevanceReason = relevance?.reason ?? null;
      item.rejectionReason = relevance && relevance.score < 10 ? "Low relevance to online sellers." : null;
      item.draft = withinAiBudget()
        ? await draftForOpportunity({
            title: item.name,
            body: item.description ?? "",
            subreddit: "bluesky",
          }).catch((err: unknown) => {
            report.errors.push(`bsky-draft:${item.url}:${String(err)}`);
            return null;
          })
        : null;
    });
    items.push(...bskyItems);
  }

  if (report.instagram === "not_configured") {
    const packs: ChannelUpsert[] = IG_PUBLIC_HASHTAGS.map((tag) => ({
      source: "instagram" as const,
      kind: "opportunity" as const,
      name: `#${tag}`,
      url: `https://www.instagram.com/explore/tags/${tag}/`,
      description: "Public hashtag. No scraping, drafts only.",
      meta: { hashtag: tag, public: true },
    }));
    await inBatches(packs, DRAFT_BATCH, async (item) => {
      const tag = String((item.meta as { hashtag?: string }).hashtag ?? "");
      if (!withinAiBudget()) return;
      const pack = await draftHashtagPack(tag).catch((err: unknown) => {
        report.errors.push(`ig-pack:${tag}:${String(err)}`);
        captureRouteError("channel_draft", { hashtag: tag }, err);
        return null;
      });
      if (pack) item.meta = { ...(item.meta as object), pack };
    });
    items.push(...packs);
  }

  const worthDrafting = items
    .filter((item) => item.kind === "community" && item.source === "reddit" && !item.rejectionReason)
    .slice(0, DRAFT_LIMIT);
  for (const item of worthDrafting) {
    if (!withinAiBudget()) break;
    const draft = await draftForChannel({
      name: item.name,
      rulesText: item.rulesText ?? "",
      allowedFormat: item.allowedFormat ?? null,
      description: item.description ?? "",
    }).catch((err: unknown) => {
      report.errors.push(`draft:${item.name}:${String(err)}`);
      return failedDraft(err);
    });
    item.draft = draft;
  }

  report.written = await upsertChannels(items);
  return report;
}
