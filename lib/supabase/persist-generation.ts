import { createHash } from "node:crypto";
import type { BrandTone } from "@/lib/ai/types";
import type { GenerationOutput } from "@/lib/ai/schema";
import type { ProductDraft } from "@/lib/extract/types";
import { createClient } from "@/lib/supabase/server";

function inputHash(product: ProductDraft, tone: BrandTone): string {
  const payload = [
    product.title,
    product.description ?? "",
    product.price ?? "",
    product.currency ?? "",
    product.brand ?? "",
    tone,
  ].join("|");
  return createHash("sha256").update(payload).digest("hex");
}

export async function persistGenerationIfSignedIn(input: {
  product: ProductDraft;
  tone: BrandTone;
  posts: GenerationOutput;
  model: string;
}): Promise<string | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const hash = inputHash(input.product, input.tone);
    const { data: existing } = await supabase
      .from("generations")
      .select("id")
      .eq("user_id", user.id)
      .eq("input_hash", hash)
      .maybeSingle();
    if (existing) return existing.id;

    const { data: productRow, error: productError } = await supabase
      .from("products")
      .insert({
        user_id: user.id,
        title: input.product.title,
        description: input.product.description,
        price: input.product.price,
        currency: input.product.currency,
        image_url: input.product.image_url,
        brand: input.product.brand,
        raw: input.product,
      })
      .select("id")
      .single();
    if (productError || !productRow) return null;

    const { data: generation, error: generationError } = await supabase
      .from("generations")
      .insert({
        user_id: user.id,
        product_id: productRow.id,
        status: "done",
        model: input.model,
        input_hash: hash,
        output: input.posts,
      })
      .select("id")
      .single();
    if (generationError || !generation) return null;
    return generation.id;
  } catch {
    return null;
  }
}
