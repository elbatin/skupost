import { extractProduct } from "@/lib/extract";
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
