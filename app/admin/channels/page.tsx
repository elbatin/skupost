import { notFound, redirect } from "next/navigation";
import { PageShell } from "@/components/PageShell";
import { listChannels } from "@/lib/admin/channels-db";
import { requireAdmin } from "@/lib/admin/guard";
import { ChannelsBoard, type TabId } from "./ChannelsBoard";

const TABS: TabId[] = ["opportunities", "channels", "directories", "instagram", "eliminated", "posted"];

export default async function ChannelsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const gate = await requireAdmin();
  if (!gate.ok && gate.kind === "unauthenticated") redirect("/login?next=/admin/channels");
  if (!gate.ok) notFound();

  const { tab: rawTab } = await searchParams;
  const tab = TABS.find((item) => item === rawTab) ?? "channels";
  const channels = await listChannels();

  return (
    <PageShell>
      <div>
        <h1 className="font-heading text-h1 font-bold">Channel Finder</h1>
        <p className="mt-space-2 max-w-measure text-small text-ink/70">
          Toplulukları tarar, puanlar ve her biri için paylaşım metni yazar. Paylaşım elle yapılır,
          buradan hiçbir yere otomatik gönderilmez.
        </p>
      </div>
      <ChannelsBoard
        channels={channels ?? []}
        tab={tab}
        redditConfigured={Boolean(
          process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET && process.env.REDDIT_USER_AGENT,
        )}
        instagramConfigured={Boolean(
          process.env.META_APP_ID &&
            process.env.META_APP_SECRET &&
            process.env.IG_BUSINESS_ACCOUNT_ID &&
            process.env.IG_ACCESS_TOKEN,
        )}
        dbConfigured={channels !== null}
      />
    </PageShell>
  );
}
