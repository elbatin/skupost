import { saveDraft } from "@/lib/admin/channels-db";
import { requireAdmin } from "@/lib/admin/guard";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { captureRouteError } from "@/lib/sentry";

export async function POST(request: Request): Promise<Response> {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();

  const gate = await requireAdmin();
  if (!gate.ok) {
    const status = gate.kind === "unauthenticated" ? 401 : 404;
    return Response.json({ error: { code: gate.kind, message: "Not available." } }, { status });
  }

  const body = (await request.json().catch(() => null)) as {
    channelId?: unknown;
    title?: unknown;
    body?: unknown;
  } | null;
  const channelId = typeof body?.channelId === "string" ? body.channelId : "";
  const title = typeof body?.title === "string" ? body.title : "";
  const draftBody = typeof body?.body === "string" ? body.body : "";
  if (!channelId) {
    return Response.json(
      { error: { code: "invalid_input", message: "Missing channel." } },
      { status: 400 },
    );
  }

  try {
    await saveDraft(channelId, { title, body: draftBody });
    return Response.json({ saved: true });
  } catch (err) {
    captureRouteError("channel_draft", { channelId }, err);
    return Response.json(
      { error: { code: "draft_failed", message: "Draft could not be saved." } },
      { status: 500 },
    );
  }
}
