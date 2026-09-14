import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { claimAnonymousGeneration } from "@/lib/supabase/claim-generation";
import { CLAIM_UUID } from "@/lib/claim/types";
import { safeNextPath } from "@/lib/auth/safe-next";
import { publicSiteOrigin } from "@/lib/http/site-url";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = publicSiteOrigin(request);
  const code = searchParams.get("code");
  const claim = searchParams.get("claim");
  const nextParam = searchParams.get("next");
  const fallback = claim && CLAIM_UUID.test(claim) ? `/p/${claim}` : "/generate";
  const next = safeNextPath(nextParam, fallback);

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(new URL("/login", origin));
    }
    if (claim && CLAIM_UUID.test(claim)) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await claimAnonymousGeneration(user.id, claim);
      }
    }
  }

  return NextResponse.redirect(new URL(next, origin));
}
