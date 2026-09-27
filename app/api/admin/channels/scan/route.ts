import { requireAdmin } from "@/lib/admin/guard";
import { runScan } from "@/lib/channels/scan";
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

  try {
    const report = await runScan();
    return Response.json({ report });
  } catch (err) {
    captureRouteError("channel_scan", {}, err);
    return Response.json(
      { error: { code: "scan_failed", message: "The scan failed. Details are in the error log." } },
      { status: 500 },
    );
  }
}
