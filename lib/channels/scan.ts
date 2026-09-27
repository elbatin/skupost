import { captureRouteError } from "@/lib/sentry";
import { upsertChannels, type ChannelUpsert } from "@/lib/admin/channels-db";
import { draftForChannel, draftForOpportunity, scoreRelevance } from "@/lib/channels/ai";
import { checkDirectories } from "@/lib/channels/directories";
import { scanHn } from "@/lib/channels/hn";
import { scanReddit } from "@/lib/channels/reddit";
import { isOpportunity, scoreChannel } from "@/lib/channels/score";

export type ScanReport = {
  reddit: "ok" | "not_configured" | "failed";
  hn: "ok" | "failed";
  directories: "ok" | "failed";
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
    items.push({
      source: "hn",
      kind: "community",
      name: "Hacker News — Show HN",
      url: "https://news.ycombinator.com/show",
      description: hn.showHnOpen
        ? "Recent Show HN posts exist for this topic."
        : "No recent Show HN posts matched.",
      scoreTotal: hn.showHnOpen ? 60 : 30,
      rejectionReason: hn.showHnOpen ? null : "No recent Show HN discussion matched the topic.",
      meta: { hits: hn.hits.slice(0, 10) },
    });
  }

  const directories = await checkDirectories().catch((err: unknown) => {
    report.directories = "failed";
    report.errors.push(`directories:${String(err)}`);
    captureRouteError("channel_scan_directories", {}, err);
    return null;
  });
  if (directories) {
    for (const dir of directories) {
      items.push({
        source: "directory",
        kind: "community",
        name: dir.name,
        url: dir.url,
        description: `${dir.note} Submit: ${dir.submitUrl}`,
        meta: { submitUrl: dir.submitUrl, pricing: dir.pricing, up: dir.up, status: dir.status },
        rejectionReason: dir.up ? null : `Page check failed${dir.status ? ` (HTTP ${dir.status})` : ""}.`,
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
