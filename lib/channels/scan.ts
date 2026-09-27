import { captureRouteError } from "@/lib/sentry";
import { upsertChannels, type ChannelUpsert } from "@/lib/admin/channels-db";
import { draftForChannel, draftForDirectory, draftForOpportunity, scoreRelevance } from "@/lib/channels/ai";
import { checkDirectories } from "@/lib/channels/directories";
import { scanHn } from "@/lib/channels/hn";
import { scanInstagram } from "@/lib/channels/instagram";
import { scanReddit } from "@/lib/channels/reddit";
import { isOpportunity, scoreChannel, scoreInstagramPost } from "@/lib/channels/score";
import { hashtagsUsedSince } from "@/lib/admin/channels-db";
import { draftForInstagram } from "@/lib/channels/ai";

export type ScanReport = {
  reddit: "ok" | "not_configured" | "failed";
  hn: "ok" | "failed";
  directories: "ok" | "failed";
  instagram: "ok" | "not_configured" | "failed";
  instagramRemaining: number | null;
  written: number;
  errors: string[];
};

const RELEVANCE_LIMIT = 15;
const DRAFT_LIMIT = 12;

export async function runScan(): Promise<ScanReport> {
  const report: ScanReport = {
    reddit: "ok",
    hn: "ok",
    directories: "ok",
    instagram: "ok",
    instagramRemaining: null,
    written: 0,
    errors: [],
  };
  const items: ChannelUpsert[] = [];
  const now = Date.now();

  const reddit = await scanReddit().catch((err: unknown) => {
    report.reddit = "failed";
    report.errors.push(`reddit:${String(err)}`);
    captureRouteError("channel_scan_reddit", {}, err);
    return null;
  });

  if (reddit && !reddit.configured) report.reddit = "not_configured";
  if (reddit && reddit.configured) {
    report.errors.push(...reddit.errors);
    if (reddit.errors.length > 0) {
      captureRouteError("channel_scan_reddit_partial", { errors: reddit.errors.slice(0, 5) });
    }

    let relevanceCalls = 0;
    for (const sub of reddit.subreddits) {
      let relevance: { score: number; reason: string } | null = null;
      if (relevanceCalls < RELEVANCE_LIMIT) {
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
        drafts < DRAFT_LIMIT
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

  const hn = await scanHn().catch((err: unknown) => {
    report.hn = "failed";
    report.errors.push(`hn:${String(err)}`);
    captureRouteError("channel_scan_hn", {}, err);
    return null;
  });
  if (hn) {
    report.errors.push(...hn.errors);
    if (hn.hits.length === 0) {
      items.push({
        source: "hn",
        kind: "community",
        name: "Hacker News",
        url: "https://news.ycombinator.com",
        description: hn.emptyReason ?? "No results.",
        meta: { emptyReason: hn.emptyReason },
      });
    }
    for (const hit of hn.hits) {
      items.push({
        source: "hn",
        kind: hit.askHn ? "opportunity" : "community",
        name: hit.title || "Hacker News",
        url: hit.url,
        description: hit.askHn ? "Ask HN thread" : "Discussion",
        meta: { points: hit.points, comments: hit.comments, askHn: hit.askHn, postedAt: hit.createdAtMs },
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
      const copy = await draftForDirectory({ name: dir.name, note: dir.note }).catch((err: unknown) => {
        report.errors.push(`directory-copy:${dir.name}:${String(err)}`);
        return null;
      });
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
      const relevance = await scoreRelevance({ name: `#${post.hashtag}`, description: post.caption }).catch(
        () => null,
      );
      const score = scoreInstagramPost({
        now,
        postedAt: post.timestampMs,
        likeCount: post.likeCount,
        commentCount: post.commentCount,
        caption: post.caption,
        relevance: relevance?.score ?? null,
      });
      const drafts =
        !score.rejected && igDrafts < DRAFT_LIMIT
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

  const worthDrafting = items
    .filter((item) => item.kind === "community" && item.source === "reddit" && !item.rejectionReason)
    .slice(0, DRAFT_LIMIT);
  for (const item of worthDrafting) {
    const draft = await draftForChannel({
      name: item.name,
      rulesText: item.rulesText ?? "",
      allowedFormat: item.allowedFormat ?? null,
      description: item.description ?? "",
    }).catch((err: unknown) => {
      report.errors.push(`draft:${item.name}:${String(err)}`);
      return null;
    });
    if (draft) item.draft = draft;
  }

  report.written = await upsertChannels(items);
  return report;
}
