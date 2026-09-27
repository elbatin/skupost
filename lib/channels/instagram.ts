import { IG_WEEKLY_HASHTAG_LIMIT } from "@/lib/channels/score";

const GRAPH = "https://graph.facebook.com/v21.0";

export { IG_PUBLIC_HASHTAGS } from "@/lib/channels/hashtags";

export const IG_HASHTAGS = [
  "shopifyseller",
  "smallbusinessowner",
  "etsyseller",
  "handmadeshop",
  "shopsmall",
  "tiktokshop",
  "ecommercebusiness",
  "productphotography",
];

export type IgMedia = {
  id: string;
  permalink: string;
  caption: string;
  likeCount: number;
  commentCount: number;
  timestampMs: number;
  hashtag: string;
};

export type IgAccount = {
  username: string;
  followers: number;
  mediaCount: number;
  lastPostAt: number | null;
};

export type IgScan =
  | { configured: false }
  | {
      configured: true;
      media: IgMedia[];
      searched: string[];
      skipped: string[];
      usedThisWeek: number;
      remaining: number;
      errors: string[];
    };

type FetchLike = typeof fetch;

export function instagramEnv(): { appId: string; appSecret: string; accountId: string; token: string } | null {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const accountId = process.env.IG_BUSINESS_ACCOUNT_ID?.trim();
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!appId || !appSecret || !accountId || !token) return null;
  return { appId, appSecret, accountId, token };
}

type GraphError = { error?: { message?: string } };

async function graph(fetchImpl: FetchLike, path: string, token: string): Promise<unknown> {
  const join = path.includes("?") ? "&" : "?";
  const res = await fetchImpl(`${GRAPH}${path}${join}access_token=${encodeURIComponent(token)}`, {
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json()) as GraphError;
  if (!res.ok) throw new Error(body.error?.message ?? `ig_${res.status}`);
  return body;
}

export async function scanInstagram(
  usedHashtags: string[],
  fetchImpl: FetchLike = fetch,
): Promise<IgScan> {
  const env = instagramEnv();
  if (!env) return { configured: false };

  const used = new Set(usedHashtags.map((h) => h.toLowerCase()));
  const fresh = IG_HASHTAGS.filter((h) => !used.has(h));
  const budget = Math.max(0, IG_WEEKLY_HASHTAG_LIMIT - used.size);
  const queue = fresh.slice(0, budget);
  const skipped = fresh.slice(budget);

  const media: IgMedia[] = [];
  const errors: string[] = [];
  const searched: string[] = [];

  for (const tag of queue) {
    try {
      const found = (await graph(
        fetchImpl,
        `/ig_hashtag_search?user_id=${env.accountId}&q=${encodeURIComponent(tag)}`,
        env.token,
      )) as { data?: { id?: string }[] };
      const hashtagId = found.data?.[0]?.id;
      if (!hashtagId) {
        errors.push(`${tag}:no_id`);
        continue;
      }
      searched.push(tag);
      const recent = (await graph(
        fetchImpl,
        `/${hashtagId}/recent_media?user_id=${env.accountId}&fields=id,caption,permalink,like_count,comments_count,timestamp&limit=25`,
        env.token,
      )) as {
        data?: {
          id?: string;
          caption?: string;
          permalink?: string;
          like_count?: number;
          comments_count?: number;
          timestamp?: string;
        }[];
      };
      for (const row of recent.data ?? []) {
        if (!row.id || !row.permalink) continue;
        media.push({
          id: row.id,
          permalink: row.permalink,
          caption: String(row.caption ?? "").slice(0, 2_000),
          likeCount: Number(row.like_count ?? 0),
          commentCount: Number(row.comments_count ?? 0),
          timestampMs: row.timestamp ? new Date(row.timestamp).getTime() : Date.now(),
          hashtag: tag,
        });
      }
    } catch (err) {
      errors.push(`${tag}:${String(err)}`);
    }
  }

  return {
    configured: true,
    media,
    searched,
    skipped,
    usedThisWeek: used.size + searched.length,
    remaining: Math.max(0, IG_WEEKLY_HASHTAG_LIMIT - used.size - searched.length),
    errors,
  };
}

export async function discoverAccount(username: string, fetchImpl: FetchLike = fetch): Promise<IgAccount | null> {
  const env = instagramEnv();
  if (!env) return null;
  const handle = username.replace(/^@/, "").trim();
  if (!handle) return null;
  const fields = `business_discovery.username(${handle}){followers_count,media_count,media.limit(1){timestamp}}`;
  const body = (await graph(fetchImpl, `/${env.accountId}?fields=${encodeURIComponent(fields)}`, env.token)) as {
    business_discovery?: {
      followers_count?: number;
      media_count?: number;
      media?: { data?: { timestamp?: string }[] };
    };
  };
  const discovery = body.business_discovery;
  if (!discovery) return null;
  const last = discovery.media?.data?.[0]?.timestamp;
  return {
    username: handle,
    followers: Number(discovery.followers_count ?? 0),
    mediaCount: Number(discovery.media_count ?? 0),
    lastPostAt: last ? new Date(last).getTime() : null,
  };
}

export function usernameFromPermalink(url: string): string | null {
  const match = url.match(/instagram\.com\/(?:p|reel)\/[^/]+\/?\?.*|(instagram\.com\/)([A-Za-z0-9._]+)/);
  if (!match || !match[2]) return null;
  const reserved = ["p", "reel", "explore", "stories", "accounts"];
  return reserved.includes(match[2]) ? null : match[2];
}
