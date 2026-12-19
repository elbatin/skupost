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
  provider: string;
}): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) {
    console.error("persist_generation_getUser", userError.message);
    return null;
  }
  if (!user) return null;

  const hash = inputHash(input.product, input.tone);
  const { data: existing, error: existingError } = await supabase
    .from("generations")
    .select("id")
    .eq("user_id", user.id)
    .eq("input_hash", hash)
    .maybeSingle();
  if (existingError) {
    console.error("persist_generation_lookup", existingError.message, existingError.code);
  }
  if (existing) return existing.id;

  const priceNumeric =
    input.product.price && Number.isFinite(Number(input.product.price))
      ? Number(input.product.price)
      : null;

  const { data: productRow, error: productError } = await supabase
    .from("products")
    .insert({
      user_id: user.id,
      title: input.product.title,
      description: input.product.description,
      price: priceNumeric,
      currency: input.product.currency,
      image_url: input.product.image_url,
      brand: input.product.brand,
      raw: input.product,
    })
    .select("id")
    .single();
  if (productError || !productRow) {
    console.error(
      "persist_generation_product",
      productError?.message ?? "no product row",
      productError?.code,
    );
    return null;
  }

  const { data: generation, error: generationError } = await supabase
    .from("generations")
    .insert({
      user_id: user.id,
      product_id: productRow.id,
      status: "done",
      model: input.model,
      provider: input.provider,
      input_hash: hash,
      output: input.posts,
      is_public: false,
    })
    .select("id")
    .single();
  if (generationError || !generation) {
    console.error(
      "persist_generation_insert",
      generationError?.message ?? "no generation row",
      generationError?.code,
    );
    return null;
  }
  return generation.id;
}
