"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import type { ChannelRecord, ChannelState } from "@/lib/admin/channels-db";

const TABS = [
  { id: "opportunities", label: "Fırsatlar" },
  { id: "channels", label: "Kanallar" },
  { id: "directories", label: "Dizinler" },
  { id: "instagram", label: "Instagram" },
  { id: "eliminated", label: "Elendi" },
  { id: "posted", label: "Paylaşıldı" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

function seeded(channel: ChannelRecord): boolean {
  return Boolean((channel.meta as { seeded?: boolean }).seeded);
}

function bluesky(channel: ChannelRecord): boolean {
  return Boolean((channel.meta as { bluesky?: boolean }).bluesky);
}

function inTab(channel: ChannelRecord, tab: TabId): boolean {
  if (channel.source === "hn") return false;
  if (tab === "posted") return channel.status === "posted";
  if (channel.status === "posted") return false;
  if (tab === "opportunities") {
    return (channel.kind === "opportunity" && channel.source !== "instagram") || bluesky(channel);
  }
  if (tab === "directories") return channel.source === "directory" && !bluesky(channel);
  if (tab === "eliminated") return Boolean(channel.rejectionReason) && channel.kind === "community";
  if (tab === "instagram") return channel.source === "instagram" && !channel.rejectionReason;
  return (
    channel.kind === "community" &&
    (channel.source === "reddit" || seeded(channel)) &&
    !channel.rejectionReason
  );
}

export function ChannelsBoard({
  channels,
  tab,
  redditConfigured,
  instagramConfigured,
  dbConfigured,
}: {
  channels: ChannelRecord[];
  tab: TabId;
  redditConfigured: boolean;
  instagramConfigured: boolean;
  dbConfigured: boolean;
}) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [redrafting, setRedrafting] = useState(false);
  const [instagramBusy, setInstagramBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const visible = channels.filter((c) => inTab(c, tab));

  async function redraftScope(scope: "" | "instagram" | "channels") {
    if (scope === "instagram") setInstagramBusy(true);
    else setRedrafting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/channels/redraft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(scope ? { scope } : {}),
      });
      const body = (await res.json()) as {
        filled?: number;
        failed?: number;
        total?: number;
        error?: { message: string };
      };
      if (!res.ok) {
        setNotice(body.error?.message ?? "Yeniden üretim başarısız.");
      } else {
        const label = scope === "instagram" ? "Instagram" : scope === "channels" ? "Kanallar" : "Boş taslak";
        setNotice(`${label}: ${body.filled ?? 0} doldu, ${body.failed ?? 0} üretilemedi. Toplam ${body.total ?? 0}.`);
        router.refresh();
      }
    } catch {
      setNotice("Yeniden üretim başarısız.");
    } finally {
      if (scope === "instagram") setInstagramBusy(false);
      else setRedrafting(false);
    }
  }

  async function scan() {
    setScanning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/channels/scan", { method: "POST" });
      const body = (await res.json()) as {
        report?: { written: number; reddit: string; instagram: string; instagramRemaining: number | null };
        error?: { message: string };
      };
      if (!res.ok || !body.report) {
        setNotice(body.error?.message ?? "Tarama başarısız.");
      } else {
        const redditNote =
          body.report.reddit === "blocked"
            ? " Reddit sunucuyu engelledi, hazır listeyle devam edildi."
            : body.report.reddit === "not_configured"
              ? " Reddit yapılandırılmadı."
              : "";
        const igNote =
          body.report.instagram === "not_configured"
            ? " Instagram yapılandırılmadı."
            : body.report.instagramRemaining !== null
              ? ` Instagram haftalık hak: ${body.report.instagramRemaining}.`
              : "";
        setNotice(`${body.report.written} kayıt güncellendi.${redditNote}${igNote}`);
        router.refresh();
      }
    } catch {
      setNotice("Tarama başarısız.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="flex flex-col gap-space-5">
      <div className="flex flex-wrap items-center justify-between gap-space-4">
        <nav className="flex flex-wrap gap-space-2">
          {TABS.map((item) => (
            <a
              key={item.id}
              href={`?tab=${item.id}`}
              className={`rounded-md border px-space-3 py-space-2 text-small ${
                item.id === tab ? "border-ink bg-ink text-paper" : "border-border-subtle text-ink"
              }`}
            >
              {item.label}
              <span className="ml-space-2 font-mono">{channels.filter((c) => inTab(c, item.id)).length}</span>
            </a>
          ))}
        </nav>
        <span className="flex flex-wrap gap-space-2">
          <button
            type="button"
            onClick={() => redraftScope("channels")}
            disabled={redrafting || instagramBusy || scanning || !dbConfigured}
            className="rounded-md border border-ink px-space-4 py-space-2 text-small font-semibold text-ink disabled:opacity-50"
          >
            {redrafting ? "Üretiliyor…" : "Kanalları yeniden üret"}
          </button>
          <button
            type="button"
            onClick={() => redraftScope("instagram")}
            disabled={instagramBusy || redrafting || scanning || !dbConfigured}
            className="rounded-md border border-ink px-space-4 py-space-2 text-small font-semibold text-ink disabled:opacity-50"
          >
            {instagramBusy ? "Üretiliyor…" : "Instagram'ı yeniden üret"}
          </button>
          <button
            type="button"
            onClick={scan}
            disabled={scanning || redrafting || instagramBusy || !dbConfigured}
            className="rounded-md bg-ink px-space-4 py-space-2 text-small font-semibold text-paper disabled:opacity-50"
          >
            {scanning ? "Taranıyor…" : "Tara"}
          </button>
        </span>
      </div>

      {!dbConfigured ? <p className="text-small text-ink/70">Veritabanı yapılandırılmadı.</p> : null}
      {notice ? <p className="text-small text-ink">{notice}</p> : null}

      {visible.length === 0 ? (
        <p className="text-body text-ink/70">Bu sekmede kayıt yok. Tara ile başla.</p>
      ) : (
        <div className="flex flex-col gap-space-4">
          {visible.map((channel) => (
            <ChannelCard key={channel.id} channel={channel} />
          ))}
        </div>
      )}

      {!redditConfigured || !instagramConfigured ? (
        <p className="text-small text-ink/45">
          {[
            !redditConfigured
              ? "Reddit yapılandırılmadı. REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET ve REDDIT_USER_AGENT eksik."
              : null,
            !instagramConfigured
              ? "Instagram yapılandırılmadı. META_APP_ID, META_APP_SECRET, IG_BUSINESS_ACCOUNT_ID ve IG_ACCESS_TOKEN eksik."
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}
    </div>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [text, setText] = useState(value);
  const [copied, setCopied] = useState(false);
  return (
    <label className="flex flex-col gap-space-1">
      <span className="font-mono text-mono-label uppercase tracking-[0.12em] text-ink/70">{label}</span>
      <span className="flex gap-space-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={Math.min(6, Math.max(1, Math.ceil(text.length / 80)))}
          className="w-full rounded-md border border-border-subtle bg-paper px-space-3 py-space-2 text-small"
        />
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          }}
          className="shrink-0 rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </span>
    </label>
  );
}

function DirectoryCopyFields({
  copy,
}: {
  copy: NonNullable<ReturnType<typeof readCopy>>;
}) {
  return (
    <div className="mt-space-4 flex flex-col gap-space-3">
      <CopyField label="Tool adı" value={copy.toolName} />
      <CopyField label="Tagline (60)" value={copy.tagline} />
      <CopyField label="Kısa açıklama (160)" value={copy.shortDescription} />
      <CopyField label="Uzun açıklama (500)" value={copy.longDescription} />
      <CopyField label="Kategori" value={copy.category} />
      <CopyField label="Etiketler" value={copy.tags.join(", ")} />
      {copy.makersComment ? <CopyField label="Maker's first comment" value={copy.makersComment} /> : null}
    </div>
  );
}

function readCopy(channel: ChannelRecord) {
  return (
    channel.meta as {
    showHn?: { title: string; firstComment: string };
    copy?: {
      toolName: string;
        tagline: string;
        shortDescription: string;
        longDescription: string;
        category: string;
        tags: string[];
        makersComment: string | null;
      } | null;
    }
  ).copy;
}

function hashtagUrl(channel: ChannelRecord): string {
  const tag = String((channel.meta as { hashtag?: string }).hashtag ?? channel.name.replace(/^#/, "")).trim();
  return `https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`;
}

function ChannelCard({ channel }: { channel: ChannelRecord }) {
  const router = useRouter();
  const [title, setTitle] = useState(channel.draftTitle);
  const [body, setBody] = useState(channel.draftBody);
  const [warning, setWarning] = useState(channel.recentPostWarning);
  const [message, setMessage] = useState<string | null>(null);
  const [redrafting, setRedrafting] = useState(false);
  const meta = channel.meta as {
    pricing?: string;
    state?: "up" | "bot_protected" | "dead";
    submitUrl?: string;
    postsLast7d?: number;
    emptyReason?: string | null;
    points?: number;
    comments?: number;
    likeCount?: number;
    commentCount?: number;
    comment?: string;
    dm?: string;
    draftStatus?: string;
    showHn?: { title: string; firstComment: string };
    platform?: string;
    promo?: string;
    pack?: {
      comments: string[];
      dm: string;
      reelIdea: string;
      reelCaption: string;
    };
  };

  async function post(path: string, payload: unknown) {
    setMessage(null);
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as { recentPostWarning?: boolean; error?: { message: string } } | null;
    if (!res.ok) {
      setMessage(data?.error?.message ?? "Kaydedilemedi.");
      return;
    }
    if (data?.recentPostWarning) setWarning(true);
    setMessage("Kaydedildi.");
  }

  async function redraft() {
    setRedrafting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/channels/redraft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ channelId: channel.id }),
      });
      const data = (await res.json().catch(() => null)) as {
        results?: { ok: boolean; error: string | null }[];
        error?: { message: string };
      } | null;
      if (!res.ok || !data?.results?.[0]?.ok) {
        setMessage(data?.results?.[0]?.error ?? data?.error?.message ?? "Metin üretilemedi.");
        return;
      }
      setMessage("Yeniden üretildi.");
      router.refresh();
    } catch {
      setMessage("Metin üretilemedi.");
    } finally {
      setRedrafting(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(`${title}\n\n${body}`.trim());
    setMessage("Kopyalandı.");
  }

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-space-3">
        <h2 className="font-heading text-h3 font-semibold">{channel.name}</h2>
        <span className="font-mono text-mono-label uppercase tracking-[0.12em] text-ink/70">
          {channel.source}
          {channel.scoreTotal !== null ? ` · ${channel.scoreTotal}` : ""}
        </span>
      </div>

      <p className="mt-space-2 text-small text-ink/70">
        {[
          channel.subscribers ? `${channel.subscribers.toLocaleString("en-US")} abone` : null,
          meta.postsLast7d !== undefined ? `son 7 gün: ${meta.postsLast7d} post` : null,
          meta.pricing ? meta.pricing : null,
          meta.state === "bot_protected" ? "reachable (bot-protected)" : null,
          meta.state === "dead" ? "dead" : null,
          meta.points !== undefined ? `${meta.points} puan, ${meta.comments} yorum` : null,
          meta.platform ? meta.platform : null,
          meta.promo ? meta.promo : null,
          channel.allowedFormat ? `izinli format: ${channel.allowedFormat}` : null,
          channel.selfPromoBanned ? "self-promo yasak" : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {channel.relevanceReason ? <p className="mt-space-2 text-small">{channel.relevanceReason}</p> : null}
      {channel.rejectionReason ? (
        <p className="mt-space-2 text-small text-ink">Elendi: {channel.rejectionReason}</p>
      ) : null}
      {meta.emptyReason ? <p className="mt-space-2 text-small text-ink">{meta.emptyReason}</p> : null}
      {readCopy(channel) ? <DirectoryCopyFields copy={readCopy(channel) as NonNullable<ReturnType<typeof readCopy>>} /> : null}
      {meta.showHn ? (
        <div className="mt-space-4 flex flex-col gap-space-3">
          <CopyField label="Başlık (80, Show HN:)" value={meta.showHn.title} />
          <CopyField label="İlk yorum" value={meta.showHn.firstComment} />
        </div>
      ) : null}
      {channel.source === "instagram" && meta.pack && meta.draftStatus !== "failed" ? (
        <div className="mt-space-4 flex flex-col gap-space-3">
          <p className="text-small text-ink/70">
            Yapıştırmadan önce köşeli parantezleri gönderiye göre doldur.
          </p>
          <a
            href={hashtagUrl(channel)}
            target="_blank"
            rel="noreferrer"
            className="w-fit rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
          >
            Hashtag&apos;i aç
          </a>
          {meta.pack.comments.map((comment, i) => (
            <CopyField key={i} label={`Yorum ${i + 1}`} value={comment} />
          ))}
          <CopyField label="DM" value={meta.pack.dm} />
          <CopyField label="Reel fikri" value={meta.pack.reelIdea} />
          <CopyField label="Reel caption" value={meta.pack.reelCaption} />
          <button
            type="button"
            onClick={redraft}
            disabled={redrafting}
            className="w-fit rounded-md border border-border-subtle px-space-3 py-space-2 text-small disabled:opacity-50"
          >
            {redrafting ? "Üretiliyor…" : "Yeniden üret"}
          </button>
        </div>
      ) : null}
      {channel.source === "instagram" && (meta.draftStatus === "failed" || !meta.pack) ? (
        <div className="mt-space-4">
          <p className="text-small text-alert">Metin üretilemedi</p>
          <button
            type="button"
            onClick={redraft}
            disabled={redrafting}
            className="mt-space-2 rounded-md border border-border-subtle px-space-3 py-space-2 text-small disabled:opacity-50"
          >
            {redrafting ? "Üretiliyor…" : "Yeniden üret"}
          </button>
          <a
            href={hashtagUrl(channel)}
            target="_blank"
            rel="noreferrer"
            className="ml-space-2 rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
          >
            Hashtag&apos;i aç
          </a>
        </div>
      ) : null}
      {warning ? (
        <p className="mt-space-2 text-small text-ink">
          Uyarı: bu kanala son 14 gün içinde zaten paylaşıldı olarak işaretlendi.
        </p>
      ) : null}

      {channel.source !== "instagram" ? (
        <div className="mt-space-4 flex flex-col gap-space-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Başlık"
            className="w-full rounded-md border border-border-subtle bg-paper px-space-3 py-space-2 text-small"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={6}
            placeholder="Gövde"
            className="w-full rounded-md border border-border-subtle bg-paper px-space-3 py-space-2 text-small"
          />
          {channel.draftStatus === "failed" || (!title.trim() && !body.trim()) ? (
            <div className="flex flex-wrap items-center gap-space-2">
              <p className="text-small text-alert">Metin üretilemedi</p>
              <button
                type="button"
                onClick={redraft}
                disabled={redrafting}
                className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small disabled:opacity-50"
              >
                {redrafting ? "Üretiliyor…" : "Yeniden üret"}
              </button>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-space-2">
            <button type="button" onClick={copy} className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small">
              Copy
            </button>
            <a
              href={meta.submitUrl || channel.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
            >
              Open channel
            </a>
            <button
              type="button"
              onClick={() => post("/api/admin/channels/draft", { channelId: channel.id, title, body })}
              className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
            >
              Taslağı kaydet
            </button>
            {(["posted", "skipped"] as ChannelState[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => post("/api/admin/channels/status", { channelId: channel.id, status })}
                className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
              >
                {status === "posted" ? "Paylaşıldı" : "Atla"}
              </button>
            ))}
          </div>
          {message ? <p className="text-small text-ink/70">{message}</p> : null}
        </div>
      ) : message ? (
        <p className="mt-space-3 text-small text-ink/70">{message}</p>
      ) : null}
    </Card>
  );
}
