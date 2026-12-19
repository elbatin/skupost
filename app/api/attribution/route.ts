import { cookies } from "next/headers";
import { applySignupAttribution } from "@/lib/attribution/apply";
import { ACQUISITION_COOKIE } from "@/lib/attribution/touch";
import { csrfRejected, sameOriginMutatingRequest } from "@/lib/http/csrf";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!sameOriginMutatingRequest(request)) return csrfRejected();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const jar = await cookies();
  await applySignupAttribution(user.id, jar.get(ACQUISITION_COOKIE)?.value);
  return Response.json({ ok: true });
}
