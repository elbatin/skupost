import { createClient } from "@supabase/supabase-js";
import { CLAIM_UUID, type ClaimErrorCode } from "@/lib/claim/types";

export type ClaimResult =
  | { ok: true; generationId: string }
  | { ok: false; code: ClaimErrorCode };

export async function claimAnonymousGeneration(
  userId: string,
  generationId: string,
): Promise<ClaimResult> {
  if (!CLAIM_UUID.test(generationId)) return { ok: false, code: "claim_invalid" };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return { ok: false, code: "claim_not_found" };

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: row, error } = await supabase
    .from("generations")
    .select("id, user_id, product_id")
    .eq("id", generationId)
    .maybeSingle();
  if (error) {
    console.error("claim_generation_lookup", error.message, error.code);
    return { ok: false, code: "claim_not_found" };
  }
  if (!row) return { ok: false, code: "claim_not_found" };
  if (row.user_id === userId) return { ok: true, generationId };
  if (row.user_id) return { ok: false, code: "claim_taken" };

  const { data: claimed, error: claimError } = await supabase
    .from("generations")
    .update({ user_id: userId })
    .eq("id", generationId)
    .is("user_id", null)
    .select("id")
    .maybeSingle();
  if (claimError) {
    console.error("claim_generation_update", claimError.message, claimError.code);
    return { ok: false, code: "claim_not_found" };
  }
  if (!claimed) return { ok: false, code: "claim_taken" };

  if (row.product_id) {
    const { error: productError } = await supabase
      .from("products")
      .update({ user_id: userId })
      .eq("id", row.product_id)
      .is("user_id", null);
    if (productError) {
      console.error("claim_product_update", productError.message, productError.code);
    }
  }

  return { ok: true, generationId };
}
