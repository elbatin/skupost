const ALGOLIA = "https://hn.algolia.com/api/v1/search_by_date";
const WINDOW_SECONDS = 30 * 24 * 60 * 60;

export const HN_QUERIES = [
  "shopify",
  "ecommerce",
  "social media content",
  "product marketing",
  "instagram marketing",
];

export type HnHit = {
  objectId: string;
  title: string;
  url: string;
  createdAtMs: number;
  points: number;
  comments: number;
  askHn: boolean;
};

export type HnScan = { hits: HnHit[]; errors: string[]; emptyReason: string | null };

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
  const since = Math.floor(Date.now() / 1000) - WINDOW_SECONDS;

  async function search(query: string, tags: string): Promise<AlgoliaHit[]> {
    const params = new URLSearchParams({
      query,
      tags,
      hitsPerPage: "20",
      numericFilters: `created_at_i>${since}`,
    });
    const res = await fetchImpl(`${ALGOLIA}?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`hn_${res.status}`);
    const body = (await res.json()) as { hits?: AlgoliaHit[] };
    return body.hits ?? [];
  }

  for (const query of HN_QUERIES) {
    for (const tags of ["story", "ask_hn"]) {
      try {
        for (const row of await search(query, tags)) {
          const id = String(row.objectID ?? "");
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const title = String(row.title ?? "");
          hits.push({
            objectId: id,
            title,
            url: `https://news.ycombinator.com/item?id=${id}`,
            createdAtMs: Number(row.created_at_i ?? 0) * 1000,
            points: Number(row.points ?? 0),
            comments: Number(row.num_comments ?? 0),
            askHn: /^ask hn/i.test(title) || tags === "ask_hn",
          });
        }
      } catch (err) {
        errors.push(`${tags}:${query}:${String(err)}`);
      }
    }
  }

  hits.sort((a, b) => b.createdAtMs - a.createdAtMs);
  const emptyReason =
    hits.length === 0
      ? errors.length > 0
        ? `Algolia returned errors: ${errors.slice(0, 3).join("; ")}`
        : `No Ask HN or story in the last 30 days matched: ${HN_QUERIES.join(", ")}.`
      : null;
  return { hits: hits.slice(0, 25), errors, emptyReason };
}
