const ALGOLIA = "https://hn.algolia.com/api/v1/search";

export const HN_QUERIES = ["skupost social media captions ecommerce", "ai caption generator shopify"];

export type HnHit = {
  objectId: string;
  title: string;
  url: string;
  createdAtMs: number;
  points: number;
  comments: number;
  showHn: boolean;
};

export type HnScan = { hits: HnHit[]; showHnOpen: boolean; errors: string[] };

type AlgoliaHit = {
  objectID?: string;
  title?: string;
  url?: string;
  created_at_i?: number;
  points?: number;
  num_comments?: number;
};

export async function scanHn(fetchImpl: typeof fetch = fetch): Promise<HnScan> {
  const hits: HnHit[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  async function search(query: string, tags: string): Promise<AlgoliaHit[]> {
    const params = new URLSearchParams({ query, tags, hitsPerPage: "15" });
    const res = await fetchImpl(`${ALGOLIA}?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`hn_${res.status}`);
    const body = (await res.json()) as { hits?: AlgoliaHit[] };
    return body.hits ?? [];
  }

  for (const query of HN_QUERIES) {
    try {
      for (const row of await search(query, "story")) {
        const id = String(row.objectID ?? "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const title = String(row.title ?? "");
        hits.push({
          objectId: id,
          title,
          url: row.url || `https://news.ycombinator.com/item?id=${id}`,
          createdAtMs: Number(row.created_at_i ?? 0) * 1000,
          points: Number(row.points ?? 0),
          comments: Number(row.num_comments ?? 0),
          showHn: /^show hn/i.test(title),
        });
      }
    } catch (err) {
      errors.push(`${query}:${String(err)}`);
    }
  }

  const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const showHnOpen = hits.some((h) => h.showHn && h.createdAtMs > monthAgo);
  return { hits, showHnOpen, errors };
}
