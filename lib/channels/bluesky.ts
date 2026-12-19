const SEARCH = "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts";
const WINDOW_MS = 72 * 60 * 60 * 1000;

export const BLUESKY_QUERIES = [
  "shopify store",
  "etsy shop",
  "small business instagram",
  "what to post",
  "product photos caption",
];

export type BlueskyPost = {
  uri: string;
  url: string;
  text: string;
  author: string;
  createdAtMs: number;
  query: string;
};

export type BlueskyScan = { posts: BlueskyPost[]; errors: string[] };

type BskyRecord = {
  uri?: string;
  record?: { text?: string; createdAt?: string };
  author?: { handle?: string };
};

export async function scanBluesky(fetchImpl: typeof fetch = fetch): Promise<BlueskyScan> {
  const posts: BlueskyPost[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();

  for (const query of BLUESKY_QUERIES) {
    try {
      const params = new URLSearchParams({ q: query, sort: "latest", limit: "25", since });
      const res = await fetchImpl(`${SEARCH}?${params}`, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`bsky_${res.status}`);
      const raw = await res.text();
      if (!raw.trim().startsWith("{")) throw new Error("bsky_non_json");
      const body = JSON.parse(raw) as { posts?: BskyRecord[] };
      for (const row of body.posts ?? []) {
        const uri = String(row.uri ?? "");
        if (!uri || seen.has(uri)) continue;
        const createdAtMs = row.record?.createdAt ? new Date(row.record.createdAt).getTime() : 0;
        if (!createdAtMs || Date.now() - createdAtMs > WINDOW_MS) continue;
        seen.add(uri);
        const handle = String(row.author?.handle ?? "");
        const [, , did, , rkey] = uri.split("/");
        posts.push({
          uri,
          url: did && rkey && handle ? `https://bsky.app/profile/${handle}/post/${rkey}` : "https://bsky.app",
          text: String(row.record?.text ?? "").slice(0, 1_000),
          author: handle,
          createdAtMs,
          query,
        });
      }
    } catch (err) {
      errors.push(`${query}:${String(err)}`);
    }
  }

  return { posts: posts.slice(0, 25), errors };
}
