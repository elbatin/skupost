import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { BrandTone } from "@/lib/ai/types";
import type { GenerationOutput } from "@/lib/ai/schema";
import type { ProductDraft } from "@/lib/extract/types";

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

export async function persistAnonymousGeneration(input: {
  product: ProductDraft;
  tone: BrandTone;
  posts: GenerationOutput;
  model: string;
  provider: string;
}): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const priceNumeric =
    input.product.price && Number.isFinite(Number(input.product.price))
      ? Number(input.product.price)
      : null;

  const { data: productRow, error: productError } = await supabase
    .from("products")
    .insert({
      user_id: null,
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
      "persist_anonymous_product",
      productError?.message ?? "no product row",
      productError?.code,
    );
    return null;
  }

  const { data: generation, error: generationError } = await supabase
    .from("generations")
    .insert({
      user_id: null,
      product_id: productRow.id,
      status: "done",
      model: input.model,
      provider: input.provider,
      input_hash: inputHash(input.product, input.tone),
      output: input.posts,
      is_public: true,
    })
    .select("id")
    .single();
  if (generationError || !generation) {
    console.error(
      "persist_anonymous_insert",
      generationError?.message ?? "no generation row",
      generationError?.code,
    );
    return null;
  }
  return generation.id;
}
