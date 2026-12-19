import { getChannel, listChannels } from "@/lib/admin/channels-db";
import { requireAdmin } from "@/lib/admin/guard";
import { isChannelTab, needsRedraft, redraftChannels } from "@/lib/channels/redraft";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { captureRouteError } from "@/lib/sentry";

export const maxDuration = 300;

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();

  const gate = await requireAdmin();
  if (!gate.ok) {
    const status = gate.kind === "unauthenticated" ? 401 : 404;
    return Response.json({ error: { code: gate.kind, message: "Not available." } }, { status });
  }

  const body = (await request.json().catch(() => null)) as { channelId?: unknown; scope?: unknown } | null;
  const channelId = typeof body?.channelId === "string" ? body.channelId : "";
  const scope = body?.scope === "instagram" || body?.scope === "channels" ? body.scope : "";

  try {
    const all = channelId ? null : await listChannels();
    const targets = channelId
      ? [await getChannel(channelId)].filter((channel): channel is NonNullable<typeof channel> => Boolean(channel))
      : scope === "instagram"
        ? (all ?? []).filter((channel) => channel.source === "instagram" && !channel.rejectionReason)
        : scope === "channels"
          ? (all ?? []).filter(isChannelTab)
          : (all ?? []).filter(needsRedraft);
    if (channelId && targets.length === 0) {
      return Response.json(
        { error: { code: "not_found", message: "That card was not found." } },
        { status: 404 },
      );
    }
    const results = await redraftChannels(targets);
    return Response.json({
      total: results.length,
      filled: results.filter((result) => result.ok).length,
      failed: results.filter((result) => !result.ok).length,
      results,
    });
  } catch (err) {
    captureRouteError("channel_redraft", { channelId }, err);
    return Response.json(
      { error: { code: "redraft_failed", message: "Drafts could not be rewritten." } },
      { status: 500 },
    );
  }
}
