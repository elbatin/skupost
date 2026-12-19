import { saveDraft, upsertChannels, type ChannelRecord } from "@/lib/admin/channels-db";
import { draftForChannel, draftForSeed, draftHashtagPack, type IgHashtagPack } from "@/lib/channels/ai";
import { SEED_CHANNELS } from "@/lib/channels/seed";
import { captureRouteError } from "@/lib/sentry";

export type RedraftOutcome = {
  channelId: string;
  name: string;
  ok: boolean;
  error: string | null;
};

const GROUP_SIZE = 4;
const ATTEMPTS = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashtagOf(channel: ChannelRecord): string {
  const meta = channel.meta as { hashtag?: string };
  if (typeof meta.hashtag === "string" && meta.hashtag.trim()) return meta.hashtag.trim();
  return channel.name.replace(/^#/, "").trim();
}

function packFilled(channel: ChannelRecord): boolean {
  const pack = (channel.meta as { pack?: IgHashtagPack }).pack;
  return Boolean(
    pack &&
      pack.comments?.length === 3 &&
      pack.comments.every((comment) => /\[product\]/i.test(comment) && /\[detail\]/i.test(comment)) &&
      pack.dm?.trim() &&
      pack.reelIdea?.trim() &&
      pack.reelCaption?.trim(),
  );
}

export function isChannelTab(channel: ChannelRecord): boolean {
  if (channel.status === "posted") return false;
  if (channel.source === "hn") return false;
  if (channel.kind !== "community") return false;
  if (channel.rejectionReason) return false;
  return channel.source === "reddit";
}

export function needsRedraft(channel: ChannelRecord): boolean {
  if (channel.status === "posted") return false;
  if (channel.source === "instagram") return !packFilled(channel);
  if (channel.source === "directory") return false;
  if (channel.kind === "opportunity") return false;
  if (channel.rejectionReason) return false;
  if (channel.source !== "reddit") return false;
  if (channel.draftStatus === "failed") return true;
  return !channel.draftTitle.trim() || !channel.draftBody.trim();
}

async function writeFailure(channel: ChannelRecord, message: string): Promise<void> {
  captureRouteError("channel_redraft", { channelId: channel.id, name: channel.name, error: message });
  if (channel.source === "instagram") {
    const rest = { ...(channel.meta as Record<string, unknown>) };
    delete rest.pack;
    delete rest.draftError;
    await upsertChannels([
      {
        source: channel.source,
        kind: channel.kind,
        name: channel.name,
        url: channel.url,
        description: channel.description,
        meta: { ...rest, draftStatus: "failed", draftError: message },
      },
    ]);
    return;
  }
  await saveDraft(channel.id, { title: "", body: "", status: "failed", error: message });
}

async function writeOnce(channel: ChannelRecord): Promise<void> {
  if (channel.source === "instagram") {
    const pack = await draftHashtagPack(hashtagOf(channel));
    await upsertChannels([
      {
        source: channel.source,
        kind: channel.kind,
        name: channel.name,
        url: channel.url,
        description: channel.description,
        meta: { ...channel.meta, pack, draftStatus: "ok", draftError: null },
      },
    ]);
    return;
  }

  const seed = SEED_CHANNELS.find((item) => item.url === channel.url);
  const draft = seed
    ? await draftForSeed({
        name: seed.name,
        promo: seed.promo,
        allowedThread: seed.allowedThread,
        note: seed.note,
      })
    : await draftForChannel({
        name: channel.name,
        rulesText: channel.rulesText,
        allowedFormat: channel.allowedFormat,
        description: channel.description,
      });
  await saveDraft(channel.id, { title: draft.title, body: draft.body, status: "ok", error: null });
}

async function writeWithRetry(channel: ChannelRecord): Promise<RedraftOutcome> {
  let last = "The model returned nothing usable.";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      await writeOnce(channel);
      return { channelId: channel.id, name: channel.name, ok: true, error: null };
    } catch (err) {
      last = err instanceof Error && err.message.trim() ? err.message.slice(0, 300) : last;
      if (attempt < ATTEMPTS) await sleep(1500 * attempt);
    }
  }
  await writeFailure(channel, last).catch((err: unknown) => {
    captureRouteError("channel_redraft_save", { channelId: channel.id }, err);
  });
  return { channelId: channel.id, name: channel.name, ok: false, error: last };
}

export async function redraftChannels(channels: ChannelRecord[]): Promise<RedraftOutcome[]> {
  const outcomes: RedraftOutcome[] = [];
  for (let i = 0; i < channels.length; i += GROUP_SIZE) {
    const group = channels.slice(i, i + GROUP_SIZE);
    const results = await Promise.all(group.map((channel) => writeWithRetry(channel)));
    outcomes.push(...results);
    if (i + GROUP_SIZE < channels.length) await sleep(1000);
  }
  return outcomes;
}
