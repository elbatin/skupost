const TOKEN_URL = "https://www.reddit.com/api/v1/access_token";
const API_BASE = "https://oauth.reddit.com";
const MIN_INTERVAL_MS = 1_100;
const MAX_SUBREDDITS = 25;

export const SUBREDDIT_QUERIES = [
  "shopify",
  "ecommerce",
  "etsy sellers",
  "small business",
  "dropshipping",
  "amazon fba",
  "tiktok shop",
  "social media marketing",
  "content creation",
  "entrepreneur",
  "side project",
  "saas",
];

export const OPPORTUNITY_QUERIES = [
  "caption",
  "instagram posts for my store",
  "what to post",
  "instagram content for my store",
  "social media for my shop",
  "marketing my products",
];

const PUBLIC_USER_AGENT = "skupost-channel-finder/1.0 (+https://www.skupost.com)";
const PUBLIC_INTERVAL_MS = 2_000;
const PUBLIC_REQUEST_CAP = 20;

export type RedditPost = {
  id: string;
  title: string;
  url: string;
  subreddit: string;
  createdUtcMs: number;
  selftext: string;
};

export type RedditSubreddit = {
  name: string;
  url: string;
  subscribers: number;
  description: string;
  rulesText: string;
  recentPostTimes: number[];
};

export type RedditScan =
  | { configured: false; blocked: boolean; subreddits: RedditSubreddit[]; opportunities: RedditPost[]; errors: string[] }
  | { configured: true; blocked: false; subreddits: RedditSubreddit[]; opportunities: RedditPost[]; errors: string[] };

type FetchLike = typeof fetch;

function redditEnv(): { id: string; secret: string; agent: string } | null {
  const id = process.env.REDDIT_CLIENT_ID?.trim();
  const secret = process.env.REDDIT_CLIENT_SECRET?.trim();
  const agent = process.env.REDDIT_USER_AGENT?.trim();
  if (!id || !secret || !agent) return null;
  return { id, secret, agent };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createRedditClient(fetchImpl: FetchLike = fetch) {
  const env = redditEnv();
  let lastCall = 0;

  async function throttled(url: string, init: RequestInit): Promise<Response> {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastCall);
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return fetchImpl(url, init);
  }

  async function token(): Promise<string> {
    if (!env) throw new Error("reddit_not_configured");
    const res = await throttled(TOKEN_URL, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${env.id}:${env.secret}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
        "user-agent": env.agent,
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`reddit_token_${res.status}`);
    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) throw new Error("reddit_token_missing");
    return body.access_token;
  }

  async function get(accessToken: string, path: string): Promise<unknown> {
    if (!env) throw new Error("reddit_not_configured");
    const res = await throttled(`${API_BASE}${path}`, {
      headers: { authorization: `Bearer ${accessToken}`, "user-agent": env.agent },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429) {
      await sleep(5_000);
      return get(accessToken, path);
    }
    if (!res.ok) throw new Error(`reddit_${res.status}`);
    return res.json();
  }

  return { configured: Boolean(env), token, get };
}

type ListingChild = { data?: Record<string, unknown> };

function listing(payload: unknown): Record<string, unknown>[] {
  const data = (payload as { data?: { children?: ListingChild[] } })?.data;
  return (data?.children ?? []).map((c) => c.data ?? {}).filter((d) => Object.keys(d).length > 0);
}

export async function scanRedditPublic(
  names: string[],
  fetchImpl: FetchLike = fetch,
): Promise<RedditScan> {
  const subreddits: RedditSubreddit[] = [];
  const opportunities: RedditPost[] = [];
  const errors: string[] = [];
  let calls = 0;
  let lastCall = 0;

  async function get(url: string): Promise<unknown | "blocked"> {
    if (calls >= PUBLIC_REQUEST_CAP) return "blocked";
    const wait = PUBLIC_INTERVAL_MS - (Date.now() - lastCall);
    if (wait > 0 && calls > 0) await sleep(wait);
    calls += 1;
    lastCall = Date.now();
    const res = await fetchImpl(url, {
      headers: { "user-agent": PUBLIC_USER_AGENT, accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 403 || res.status === 429) return "blocked";
    if (!res.ok) throw new Error(`reddit_${res.status}`);
    return res.json();
  }

  for (const name of names) {
    try {
      const about = await get(`https://www.reddit.com/r/${name}/about.json`);
      if (about === "blocked") return { configured: false, blocked: true, subreddits, opportunities, errors };
      const posts = await get(`https://www.reddit.com/r/${name}/new.json?limit=25`);
      if (posts === "blocked") return { configured: false, blocked: true, subreddits, opportunities, errors };
      const aboutData = (about as { data?: Record<string, unknown> }).data ?? {};
      subreddits.push({
        name,
        url: `https://www.reddit.com/r/${name}`,
        subscribers: Number(aboutData.subscribers ?? 0),
        description: String(aboutData.public_description ?? "").slice(0, 600),
        rulesText: "",
        recentPostTimes: listing(posts)
          .map((p) => Number(p.created_utc ?? 0) * 1000)
          .filter((t) => t > 0),
      });
    } catch (err) {
      errors.push(`public:${name}:${String(err)}`);
    }
  }

  const weekAgo = Date.now() / 1000 - 7 * 24 * 60 * 60;
  const seenPosts = new Set<string>();
  for (const query of OPPORTUNITY_QUERIES.slice(0, 3)) {
    try {
      const payload = await get(
        `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=new&t=week&limit=25`,
      );
      if (payload === "blocked") return { configured: false, blocked: true, subreddits, opportunities, errors };
      for (const row of listing(payload)) {
        const created = Number(row.created_utc ?? 0);
        const id = String(row.id ?? "");
        if (!id || created < weekAgo || seenPosts.has(id)) continue;
        seenPosts.add(id);
        const permalink = String(row.permalink ?? "");
        opportunities.push({
          id,
          title: String(row.title ?? ""),
          url: permalink ? `https://www.reddit.com${permalink}` : String(row.url ?? ""),
          subreddit: String(row.subreddit ?? ""),
          createdUtcMs: created * 1000,
          selftext: String(row.selftext ?? "").slice(0, 1_500),
        });
      }
    } catch (err) {
      errors.push(`public-search:${query}:${String(err)}`);
    }
  }

  return { configured: false, blocked: false, subreddits, opportunities, errors };
}

export async function scanReddit(fetchImpl: FetchLike = fetch): Promise<RedditScan> {
  const client = createRedditClient(fetchImpl);
  if (!client.configured) return { configured: false, blocked: false, subreddits: [], opportunities: [], errors: [] };

  const errors: string[] = [];
  let accessToken: string;
  try {
    accessToken = await client.token();
  } catch (err) {
    return { configured: true, blocked: false, subreddits: [], opportunities: [], errors: [String(err)] };
  }

  const seen = new Set<string>();
  const names: string[] = [];
  for (const query of SUBREDDIT_QUERIES) {
    if (names.length >= MAX_SUBREDDITS) break;
    try {
      const payload = await client.get(
        accessToken,
        `/subreddits/search?q=${encodeURIComponent(query)}&limit=3&include_over_18=false`,
      );
      for (const row of listing(payload)) {
        const name = String(row.display_name ?? "");
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        names.push(name);
        if (names.length >= MAX_SUBREDDITS) break;
      }
    } catch (err) {
      errors.push(`search:${query}:${String(err)}`);
    }
  }

  const subreddits: RedditSubreddit[] = [];
  for (const name of names) {
    try {
      const [about, posts, rules] = await Promise.all([
        client.get(accessToken, `/r/${name}/about`),
        client.get(accessToken, `/r/${name}/new?limit=25`),
        client.get(accessToken, `/r/${name}/about/rules`),
      ]);
      const aboutData = (about as { data?: Record<string, unknown> }).data ?? {};
      const ruleRows = ((rules as { rules?: { description?: string; short_name?: string }[] }).rules ?? [])
        .map((r) => `${r.short_name ?? ""}: ${r.description ?? ""}`)
        .join("\n");
      subreddits.push({
        name,
        url: `https://www.reddit.com/r/${name}`,
        subscribers: Number(aboutData.subscribers ?? 0),
        description: String(aboutData.public_description ?? aboutData.description ?? "").slice(0, 600),
        rulesText: ruleRows.slice(0, 4_000),
        recentPostTimes: listing(posts)
          .map((p) => Number(p.created_utc ?? 0) * 1000)
          .filter((t) => t > 0),
      });
    } catch (err) {
      errors.push(`subreddit:${name}:${String(err)}`);
    }
  }

  const weekAgo = Date.now() / 1000 - 7 * 24 * 60 * 60;
  const opportunities: RedditPost[] = [];
  const seenPosts = new Set<string>();
  for (const query of OPPORTUNITY_QUERIES) {
    try {
      const payload = await client.get(
        accessToken,
        `/search?q=${encodeURIComponent(query)}&sort=new&t=week&type=link&limit=25`,
      );
      for (const row of listing(payload)) {
        const created = Number(row.created_utc ?? 0);
        const id = String(row.id ?? "");
        if (!id || created < weekAgo || seenPosts.has(id)) continue;
        seenPosts.add(id);
        const permalink = String(row.permalink ?? "");
        opportunities.push({
          id,
          title: String(row.title ?? ""),
          url: permalink ? `https://www.reddit.com${permalink}` : String(row.url ?? ""),
          subreddit: String(row.subreddit ?? ""),
          createdUtcMs: created * 1000,
          selftext: String(row.selftext ?? "").slice(0, 1_500),
        });
      }
    } catch (err) {
      errors.push(`opportunity:${query}:${String(err)}`);
    }
  }

  return { configured: true, blocked: false, subreddits, opportunities, errors };
}
