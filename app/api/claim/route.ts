import { createClient } from "@/lib/supabase/server";
import { claimAnonymousGeneration } from "@/lib/supabase/claim-generation";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import {
  CLAIM_MESSAGES,
  CLAIM_STATUS,
  CLAIM_UUID,
  type ClaimErrorCode,
} from "@/lib/claim/types";

function jsonError(code: ClaimErrorCode) {
  return Response.json(
    { error: { code, message: CLAIM_MESSAGES[code] } },
    { status: CLAIM_STATUS[code] },
  );
}

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("unauthenticated");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("claim_invalid");
  }
  const generationId =
    body && typeof body === "object" && "generationId" in body
      ? (body as { generationId?: unknown }).generationId
      : null;
  if (typeof generationId !== "string" || !CLAIM_UUID.test(generationId)) {
    return jsonError("claim_invalid");
  }

  const result = await claimAnonymousGeneration(user.id, generationId);
  if (!result.ok) return jsonError(result.code);
  return Response.json({ generationId: result.generationId });
}
