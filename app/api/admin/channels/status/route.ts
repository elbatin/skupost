import { setStatus, type ChannelState } from "@/lib/admin/channels-db";
import { requireAdmin } from "@/lib/admin/guard";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { captureRouteError } from "@/lib/sentry";

const STATUSES: ChannelState[] = ["new", "posted", "skipped"];

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();

  const gate = await requireAdmin();
  if (!gate.ok) {
    const status = gate.kind === "unauthenticated" ? 401 : 404;
    return Response.json({ error: { code: gate.kind, message: "Not available." } }, { status });
  }

  const body = (await request.json().catch(() => null)) as {
    channelId?: unknown;
    status?: unknown;
  } | null;
  const channelId = typeof body?.channelId === "string" ? body.channelId : "";
  const status = STATUSES.find((s) => s === body?.status);
  if (!channelId || !status) {
    return Response.json(
      { error: { code: "invalid_input", message: "Missing channel or status." } },
      { status: 400 },
    );
  }

  try {
    const result = await setStatus(channelId, status);
    return Response.json(result);
  } catch (err) {
    captureRouteError("channel_status", { channelId }, err);
    return Response.json(
      { error: { code: "status_failed", message: "Status could not be saved." } },
      { status: 500 },
    );
  }
}
