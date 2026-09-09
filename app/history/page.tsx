import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/EmptyState";
import { HistoryList } from "@/app/history/HistoryList";
import { createClient } from "@/lib/supabase/server";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: rows } = await supabase
    .from("generations")
    .select("id, created_at, is_public, products ( title )")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const list = (rows ?? []).map((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products;
    return {
      id: row.id,
      created_at: row.created_at,
      is_public: row.is_public,
      title: product?.title?.trim() || "Posts",
    };
  });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">History</h1>
      {!list.length ? (
        <EmptyState
          title="No saved posts yet"
          body="Generate posts while signed in to see them here."
          action={
            <Link href="/generate" className="text-small font-semibold underline">
              Generate posts
            </Link>
          }
        />
      ) : (
        <HistoryList rows={list} />
      )}
    </main>
  );
}
