"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import type { ChannelRecord, ChannelState } from "@/lib/admin/channels-db";

const TABS = [
  { id: "opportunities", label: "Fırsatlar" },
  { id: "channels", label: "Kanallar" },
  { id: "directories", label: "Dizinler" },
  { id: "rejected", label: "Elendi" },
  { id: "posted", label: "Paylaşıldı" },
] as const;

export type TabId = (typeof TABS)[number]["id"];

function inTab(channel: ChannelRecord, tab: TabId): boolean {
  if (tab === "posted") return channel.status === "posted";
  if (channel.status === "posted") return false;
  if (tab === "opportunities") return channel.kind === "opportunity";
  if (tab === "directories") return channel.source === "directory";
  if (tab === "rejected") return Boolean(channel.rejectionReason) && channel.kind === "community";
  return channel.kind === "community" && channel.source !== "directory" && !channel.rejectionReason;
}

export function ChannelsBoard({
  channels,
  tab,
  redditConfigured,
  dbConfigured,
}: {
  channels: ChannelRecord[];
  tab: TabId;
  redditConfigured: boolean;
  dbConfigured: boolean;
}) {
  const router = useRouter();
  const [scanning, setScanning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const visible = channels.filter((c) => inTab(c, tab));

  async function scan() {
    setScanning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/channels/scan", { method: "POST" });
      const body = (await res.json()) as { report?: { written: number; reddit: string }; error?: { message: string } };
      if (!res.ok || !body.report) {
        setNotice(body.error?.message ?? "Tarama başarısız.");
      } else {
        const redditNote = body.report.reddit === "not_configured" ? " Reddit yapılandırılmadı." : "";
        setNotice(`${body.report.written} kayıt güncellendi.${redditNote}`);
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
        <button
          type="button"
          onClick={scan}
          disabled={scanning || !dbConfigured}
          className="rounded-md bg-ink px-space-4 py-space-2 text-small font-semibold text-paper disabled:opacity-50"
        >
          {scanning ? "Taranıyor…" : "Tara"}
        </button>
      </div>

      {!redditConfigured ? (
        <p className="text-small text-ink/70">
          Reddit yapılandırılmadı. REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET ve REDDIT_USER_AGENT eksik.
        </p>
      ) : null}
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
    </div>
  );
}

function ChannelCard({ channel }: { channel: ChannelRecord }) {
  const [title, setTitle] = useState(channel.draftTitle);
  const [body, setBody] = useState(channel.draftBody);
  const [warning, setWarning] = useState(channel.recentPostWarning);
  const [message, setMessage] = useState<string | null>(null);
  const meta = channel.meta as { pricing?: string; up?: boolean; submitUrl?: string; postsLast7d?: number };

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
          meta.up === false ? "sayfa kapalı" : null,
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
      {warning ? (
        <p className="mt-space-2 text-small text-ink">
          Uyarı: bu kanala son 14 gün içinde zaten paylaşıldı olarak işaretlendi.
        </p>
      ) : null}

      {channel.kind !== "community" || channel.source === "reddit" ? (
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
      ) : (
        <div className="mt-space-4 flex gap-space-2">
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
            onClick={() => post("/api/admin/channels/status", { channelId: channel.id, status: "posted" })}
            className="rounded-md border border-border-subtle px-space-3 py-space-2 text-small"
          >
            Paylaşıldı
          </button>
        </div>
      )}
    </Card>
  );
}
