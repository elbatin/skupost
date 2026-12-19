import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { spamWarning, SPAM_WINDOW_DAYS } from "@/lib/channels/score";

export type ChannelSource = "reddit" | "hn" | "directory" | "instagram" | "seed" | "bluesky";
export type ChannelKind = "community" | "opportunity";
export type ChannelState = "new" | "posted" | "skipped";

export type ChannelRecord = {
  id: string;
  source: ChannelSource;
  kind: ChannelKind;
  name: string;
  url: string;
  subscribers: number | null;
  description: string;
  rulesText: string;
  scoreActivity: number | null;
  scoreRelevance: number | null;
  scorePromotion: number | null;
  scoreAudience: number | null;
  scoreTotal: number | null;
  relevanceReason: string | null;
  allowedFormat: string | null;
  selfPromoBanned: boolean;
  rejectionReason: string | null;
  meta: Record<string, unknown>;
  scannedAt: string;
  draftTitle: string;
  draftBody: string;
  draftStatus: "ok" | "failed";
  draftError: string | null;
  status: ChannelState;
  statusAt: string | null;
  recentPostWarning: boolean;
};

export type ChannelUpsert = {
  source: ChannelSource;
  kind: ChannelKind;
  name: string;
  url: string;
  subscribers?: number | null;
  description?: string;
  rulesText?: string;
  scoreActivity?: number | null;
  scoreRelevance?: number | null;
  scorePromotion?: number | null;
  scoreAudience?: number | null;
  scoreTotal?: number | null;
  relevanceReason?: string | null;
  allowedFormat?: string | null;
  selfPromoBanned?: boolean;
  rejectionReason?: string | null;
  meta?: Record<string, unknown>;
  draft?: { title: string; body: string; status?: "ok" | "failed"; error?: string | null } | null;
};

function admin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ChannelRow = {
  id: string;
  source: ChannelSource;
  kind: ChannelKind;
  name: string;
  url: string;
  subscribers: number | null;
  description: string;
  rules_text: string;
  score_activity: number | null;
  score_relevance: number | null;
  score_promotion: number | null;
  score_audience: number | null;
  score_total: number | null;
  relevance_reason: string | null;
  allowed_format: string | null;
  self_promo_banned: boolean;
  rejection_reason: string | null;
  meta: Record<string, unknown> | null;
  scanned_at: string;
  channel_drafts:
    | { title: string; body: string; status?: string | null; error?: string | null }[]
    | { title: string; body: string; status?: string | null; error?: string | null }
    | null;
};

function mapRow(
  row: ChannelRow,
  status: { status: ChannelState; created_at: string } | undefined,
  recentPostWarning: boolean,
): ChannelRecord {
  const draft = Array.isArray(row.channel_drafts) ? row.channel_drafts[0] : row.channel_drafts;
  return {
    id: row.id,
    source: row.source,
    kind: row.kind,
    name: row.name,
    url: row.url,
    subscribers: row.subscribers,
    description: row.description,
    rulesText: row.rules_text,
    scoreActivity: row.score_activity,
    scoreRelevance: row.score_relevance,
    scorePromotion: row.score_promotion,
    scoreAudience: row.score_audience,
    scoreTotal: row.score_total,
    relevanceReason: row.relevance_reason,
    allowedFormat: row.allowed_format,
    selfPromoBanned: row.self_promo_banned,
    rejectionReason: row.rejection_reason,
    meta: row.meta ?? {},
    scannedAt: row.scanned_at,
    draftTitle: draft?.title ?? "",
    draftBody: draft?.body ?? "",
    draftStatus: draft?.status === "failed" ? "failed" : "ok",
    draftError: draft?.error ?? null,
    status: status?.status ?? "new",
    statusAt: status?.created_at ?? null,
    recentPostWarning,
  };
}

export async function hashtagsUsedSince(sinceIso: string): Promise<string[]> {
  const supabase = admin();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("channels")
    .select("meta")
    .eq("source", "instagram")
    .gte("scanned_at", sinceIso);
  if (error) throw new Error(error.message);
  const tags = new Set<string>();
  for (const row of data ?? []) {
    const tag = (row.meta as { hashtag?: string } | null)?.hashtag;
    if (tag) tags.add(tag.toLowerCase());
  }
  return [...tags];
}

export async function listChannels(): Promise<ChannelRecord[] | null> {
  const supabase = admin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("channels")
    .select("*, channel_drafts(title, body, status, error)")
    .order("score_total", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as ChannelRow[];
  const ids = rows.map((r) => r.id);
  const latest = new Map<string, { status: ChannelState; created_at: string }>();
  const postedRecently = new Set<string>();

  if (ids.length > 0) {
    const { data: statuses, error: statusError } = await supabase
      .from("channel_status")
      .select("channel_id, status, created_at")
      .in("channel_id", ids)
      .order("created_at", { ascending: false });
    if (statusError) throw new Error(statusError.message);

    const windowStart = Date.now() - SPAM_WINDOW_DAYS * 24 * 60 * 60 * 1000;
    for (const row of statuses ?? []) {
      const id = String(row.channel_id);
      if (!latest.has(id)) latest.set(id, { status: row.status as ChannelState, created_at: row.created_at });
      if (row.status === "posted" && new Date(row.created_at).getTime() >= windowStart) {
        postedRecently.add(id);
      }
    }
  }

  return rows.map((row) => mapRow(row, latest.get(row.id), postedRecently.has(row.id)));
}

export async function upsertChannels(items: ChannelUpsert[]): Promise<number> {
  const supabase = admin();
  if (!supabase) return 0;
  let written = 0;

  for (const item of items) {
    const { data, error } = await supabase
      .from("channels")
      .upsert(
        {
          source: item.source,
          kind: item.kind,
          name: item.name,
          url: item.url,
          subscribers: item.subscribers ?? null,
          description: item.description ?? "",
          rules_text: item.rulesText ?? "",
          score_activity: item.scoreActivity ?? null,
          score_relevance: item.scoreRelevance ?? null,
          score_promotion: item.scorePromotion ?? null,
          score_audience: item.scoreAudience ?? null,
          score_total: item.scoreTotal ?? null,
          relevance_reason: item.relevanceReason ?? null,
          allowed_format: item.allowedFormat ?? null,
          self_promo_banned: item.selfPromoBanned ?? false,
          rejection_reason: item.rejectionReason ?? null,
          meta: item.meta ?? {},
          scanned_at: new Date().toISOString(),
        },
        { onConflict: "url" },
      )
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    written += 1;

    if (item.draft && data?.id) {
      const { error: draftError } = await supabase.from("channel_drafts").upsert(
        {
          channel_id: data.id,
          title: item.draft.title,
          body: item.draft.body,
          status: item.draft.status ?? (item.draft.title.trim() && item.draft.body.trim() ? "ok" : "failed"),
          error: item.draft.error ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "channel_id" },
      );
      if (draftError) throw new Error(draftError.message);
    }
  }

  return written;
}

export async function saveDraft(
  channelId: string,
  draft: { title: string; body: string; status?: "ok" | "failed"; error?: string | null },
): Promise<void> {
  const supabase = admin();
  if (!supabase) throw new Error("db_not_configured");
  const status = draft.status ?? (draft.title.trim() && draft.body.trim() ? "ok" : "failed");
  const { error } = await supabase.from("channel_drafts").upsert(
    {
      channel_id: channelId,
      title: draft.title,
      body: draft.body,
      status,
      error: status === "ok" ? null : (draft.error ?? null),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "channel_id" },
  );
  if (error) throw new Error(error.message);
}

export async function getChannel(channelId: string): Promise<ChannelRecord | null> {
  const channels = await listChannels();
  return channels?.find((channel) => channel.id === channelId) ?? null;
}

export async function setStatus(
  channelId: string,
  status: ChannelState,
): Promise<{ recentPostWarning: boolean }> {
  const supabase = admin();
  if (!supabase) throw new Error("db_not_configured");

  let recentPostWarning = false;
  if (status === "posted") {
    const since = new Date(Date.now() - SPAM_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabase
      .from("channel_status")
      .select("created_at")
      .eq("channel_id", channelId)
      .eq("status", "posted")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw new Error(error.message);
    const last = data?.[0]?.created_at ? new Date(data[0].created_at).getTime() : null;
    recentPostWarning = spamWarning(last, Date.now());
  }

  const { error } = await supabase
    .from("channel_status")
    .insert({ channel_id: channelId, status });
  if (error) throw new Error(error.message);
  return { recentPostWarning };
}
