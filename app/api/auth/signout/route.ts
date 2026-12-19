import { createClient } from "@/lib/supabase/server";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  const supabase = await createClient();
  await supabase.auth.signOut();
  return Response.json({ ok: true });
}
