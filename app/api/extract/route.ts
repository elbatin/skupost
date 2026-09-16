import { extractProduct } from "@/lib/extract";

export const maxDuration = 60;
import { allowExtract, clientIp, generateLimitConfigured } from "@/lib/ai/rate-limit";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import {
  EXTRACT_MESSAGES,
  EXTRACT_STATUS,
  ExtractError,
  type ExtractErrorCode,
} from "@/lib/extract/types";

function jsonError(code: ExtractErrorCode) {
  return Response.json(
    { error: { code, message: EXTRACT_MESSAGES[code] } },
    { status: EXTRACT_STATUS[code] },
  );
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  if (!generateLimitConfigured()) {
    return Response.json(
      { error: { code: "not_configured", message: "Extract is temporarily unavailable." } },
      { status: 503 },
    );
  }
  const allowed = await allowExtract(clientIp(request));
  if (!allowed) {
    return Response.json(
      { error: { code: "rate_limited", message: "Too many extract requests. Try again later." } },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("invalid_url");
  }
  const url =
    typeof body === "object" && body && "url" in body && typeof body.url === "string"
      ? body.url
      : "";
  if (!url) return jsonError("invalid_url");

  try {
    const product = await extractProduct(url);
    return Response.json({ product });
  } catch (error) {
    if (error instanceof ExtractError) return jsonError(error.code);
    return jsonError("fetch_failed");
  }
}
