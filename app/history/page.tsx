import Link from "next/link";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/EmptyState";
import { LogOutButton } from "@/components/LogOutButton";
import { PublicToggle } from "@/app/history/PublicToggle";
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

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <div className="flex items-baseline justify-between gap-space-4">
        <h1 className="font-heading text-h1 font-bold">History</h1>
        <LogOutButton />
      </div>
      {!rows?.length ? (
        <EmptyState
          title="No saved posts yet"
          body="Generate posts while signed in to see them here."
        />
      ) : (
        <ul className="flex flex-col gap-space-4">
          {rows.map((row) => {
            const product = Array.isArray(row.products) ? row.products[0] : row.products;
            const title = product?.title?.trim() || "Posts";
            const when = new Date(row.created_at).toLocaleString("en-US");
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-baseline justify-between gap-space-3 border border-border-subtle px-space-4 py-space-3"
              >
                <div>
                  <p className="font-heading text-h3 font-semibold">{title}</p>
                  <p className="text-small">{when}</p>
                </div>
                <div className="flex items-center gap-space-4">
                  <PublicToggle id={row.id} initial={row.is_public} />
                  <Link href={`/p/${row.id}`} className="text-small font-semibold underline">
                    View
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
