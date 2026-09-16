import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicCopy } from "@/app/p/[id]/PublicCopy";
import { PageShell } from "@/components/PageShell";
import { GenerationCards } from "@/lib/generation-cards";
import { generationOutputSchema } from "@/lib/ai/schema";
import { getOwnGeneration, getPublicGeneration } from "@/lib/supabase/public-generation";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function PublicGenerationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const row = (await getPublicGeneration(id)) ?? (await getOwnGeneration(id));
  if (!row) notFound();

  const parsed = generationOutputSchema.safeParse(row.output);
  if (!parsed.success) notFound();

  const product = Array.isArray(row.products) ? row.products[0] : row.products;
  const title = product?.title?.trim() || "Posts";

  return (
    <PageShell>
      <h1 className="font-heading text-h1 font-bold">{title}</h1>
      <PublicCopy posts={parsed.data} />
      <GenerationCards posts={parsed.data} />
      <p className="text-small">
        Made with{" "}
        <Link href="/" className="underline">
          Skupost
        </Link>
      </p>
    </PageShell>
  );
}
